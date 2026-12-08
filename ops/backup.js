'use strict';

const path = require('node:path');
const fs = require('node:fs/promises');
const { createReadStream, createWriteStream } = require('node:fs');
const { createHash, randomUUID } = require('node:crypto');
const { createGzip, createGunzip } = require('node:zlib');
const { spawn } = require('node:child_process');
const { text } = require('node:stream/consumers');
const { pipeline } = require('node:stream/promises');
const { setTimeout: delay } = require('node:timers/promises');

const files = ['mysql.sql.gz', 'uploads.tar.gz'];
const manifestName = 'manifest.json';
const retentionMs = 30 * 86400000;
const freshnessMs = 86400000;
const apiHealthTimeoutMs = 120_000;
const apiHealthFormat = '{{if .State.Health}}{{.State.Health.Status}}{{else}}missing{{end}}';
const projectId = /^[a-z0-9][a-z0-9_-]{0,62}$/;
const schemaId = /^[a-z0-9_]{1,64}$/i;
const sha256 = /^[a-f0-9]{64}$/;
const helperImage = 'node:24-alpine';
const checkpoint = [
  'users',
  'service_categories',
  'services',
  'master_services',
  'work_shifts',
  'appointments',
  'appointment_items',
  'payments',
  'materials',
  'service_materials',
  'material_movements',
  'portfolio_photos',
  'notifications',
  'audit_log',
  'SequelizeMeta',
];
const mysql =
  'export MYSQL_PWD="$MYSQL_PASSWORD"; mysql --protocol=TCP -h 127.0.0.1 -u "$MYSQL_USER" "$MYSQL_DATABASE"';
const dump =
  'export MYSQL_PWD="$MYSQL_PASSWORD"; mysqldump --protocol=TCP -h 127.0.0.1 -u "$MYSQL_USER" --single-transaction --quick --skip-lock-tables --no-tablespaces --set-gtid-purged=OFF --skip-add-drop-table "$MYSQL_DATABASE"';
const restoreLabel = 'com.smart-salon.purpose';
const restorePurpose = 'isolated-restore-test';

async function docker(args, { output, input, signal } = {}) {
  const child = spawn('docker', args, {
    signal,
    stdio: [input ? 'pipe' : 'ignore', 'pipe', 'ignore'],
  });
  const exited = new Promise((resolve, reject) => {
    child.once('error', reject);
    child.once('close', (code) =>
      code === 0 ? resolve() : reject(new Error('Помилка Docker · ' + args[0])),
    );
  });
  const reading = output ? pipeline(child.stdout, ...output) : text(child.stdout);
  try {
    const [result] = await Promise.all([reading, exited, input && pipeline(...input, child.stdin)]);
    return result;
  } catch (error) {
    child.kill();
    await Promise.allSettled([exited, reading]);
    throw error;
  }
}

function exec(id, script, streams) {
  return docker(['exec', '-i', id, 'sh', '-ceu', script], streams);
}

async function inspect(kind, name, format) {
  return (await docker([kind, 'inspect', '--format', format, name])).trim();
}

async function containers(filters) {
  const args = filters.flatMap((filter) => ['--filter', filter]);
  const out = (await docker(['ps', '-q', ...args])).trim();
  return out ? out.split(/\s+/) : [];
}

async function volumeTask(volume, writable, script, streams) {
  return docker(
    [
      'run',
      '--rm',
      '--pull=never',
      '-i',
      '--network',
      'none',
      '--read-only',
      '--mount',
      'type=volume,source=' + volume + ',target=/volume' + (writable ? '' : ',readonly'),
      helperImage,
      'sh',
      '-ceu',
      script,
    ],
    streams,
  );
}

function checkProject(project) {
  if (!projectId.test(project ?? '')) throw new Error('Вкажіть назву Compose-проєкту');
}

async function locate(project, restoring) {
  checkProject(project);
  const filter = 'label=com.docker.compose.project=' + project;
  const db = await containers([filter, 'label=com.docker.compose.service=db']);
  if (db.length !== 1) throw new Error('Потрібен один запущений сервіс db у вказаному проєкті');
  const volume = project + '_uploads';
  const labels = JSON.parse(await inspect('volume', volume, '{{json .Labels}}'));
  if (
    labels?.['com.docker.compose.project'] !== project ||
    labels['com.docker.compose.volume'] !== 'uploads'
  )
    throw new Error('Том uploads не належить вказаному Compose-проєкту');
  const schema = (await exec(db[0], 'printf %s "$MYSQL_DATABASE"')).trim();
  if (!schemaId.test(schema)) throw new Error('Некоректна назва БД Compose');
  if (
    restoring &&
    (!schema.endsWith('_test') ||
      labels[restoreLabel] !== restorePurpose ||
      (await inspect('container', db[0], '{{index .Config.Labels "' + restoreLabel + '"}}')) !==
        restorePurpose)
  )
    throw new Error(
      'Для відновлення потрібні виділені тестові БД та том із docker-compose.restore.yml',
    );
  return {
    db: db[0],
    volume,
    schema,
    api: await containers([filter, 'label=com.docker.compose.service=api']),
  };
}

async function writers(volume) {
  const active = await containers(['volume=' + volume]);
  const result = await Promise.all(
    active.map(async (id) => {
      const mounts = JSON.parse(await inspect('container', id, '{{json .Mounts}}'));
      return mounts.some((mount) => mount.Name === volume && mount.RW);
    }),
  );
  return active.filter((_id, index) => result[index]);
}

async function exclusive(root, key, task) {
  const lock = path.join(root, '.' + key + '.lock');
  const handle = await fs.open(lock, 'wx');
  try {
    return await task();
  } finally {
    await handle.close();
    await fs.unlink(lock);
  }
}

async function regular(file) {
  const stat = await fs.lstat(file);
  if (!stat.isFile()) throw new Error('Очікувався звичайний файл резервної копії');
  return stat;
}

async function fileDigest(file) {
  const hash = createHash('sha256');
  for await (const data of createReadStream(file)) hash.update(data);
  return hash.digest('hex');
}

function snapshotId(project, date) {
  return 'salon-' + project + '-' + date.toISOString().replace(/[:.]/g, '');
}

async function archiveFiles(directory) {
  const entries = await fs.readdir(directory);
  return (
    entries.length === files.length + 1 &&
    [...files, manifestName].every((file) => entries.includes(file))
  );
}

async function verify(directory) {
  if (!(await fs.lstat(directory)).isDirectory() || !(await archiveFiles(directory)))
    throw new Error('Неповний або невідомий каталог резервної копії');
  const filename = path.join(directory, manifestName);
  if ((await regular(filename)).size > 32_768) throw new Error('Завеликий маніфест');
  const manifest = JSON.parse(await fs.readFile(filename, 'utf8'));
  const date = new Date(manifest.createdAt);
  if (
    manifest.version !== 1 ||
    !projectId.test(manifest.project ?? '') ||
    !schemaId.test(manifest.schema ?? '') ||
    !Number.isFinite(date.valueOf()) ||
    path.basename(directory) !== snapshotId(manifest.project, date) ||
    !sha256.test(manifest.uploads ?? '') ||
    typeof manifest.checksums !== 'string' ||
    !manifest.checksums
  )
    throw new Error('Некоректний маніфест резервної копії');
  for (const name of files) {
    const file = path.join(directory, name);
    const stat = await regular(file);
    const expected = manifest.files?.[name];
    if (
      stat.size === 0 ||
      stat.size !== expected?.bytes ||
      (await fileDigest(file)) !== expected.sha256
    )
      throw new Error('Пошкоджений файл резервної копії · ' + name);
  }
  return manifest;
}

async function latestBackup(root, project, now = Date.now()) {
  checkProject(project);
  const prefix = 'salon-' + project + '-';
  const entries = await fs.readdir(root, { withFileTypes: true }).catch((error) => {
    if (error.code === 'ENOENT') return [];
    throw error;
  });
  const newest = entries
    .filter(
      (entry) =>
        entry.isDirectory() &&
        entry.name.startsWith(prefix) &&
        /^\d{4}-\d\d-\d\dT\d{9}Z$/.test(entry.name.slice(prefix.length)),
    )
    .map((entry) => entry.name)
    .sort()
    .at(-1);
  if (!newest) throw new Error('Резервних копій цього проєкту не знайдено');
  const snapshot = path.join(root, newest);
  const { createdAt } = await verify(snapshot);
  const age = now - Date.parse(createdAt);
  if (age < 0) throw new Error('Дата останньої копії в майбутньому · ' + createdAt);
  if (age > freshnessMs) throw new Error('Останній резервній копії понад 24 години · ' + createdAt);
  return { project, snapshot, createdAt, ageHours: age / 3_600_000 };
}

async function removeSnapshot(directory) {
  for (const name of [...files, manifestName]) await regular(path.join(directory, name));
  for (const name of [...files, manifestName]) await fs.unlink(path.join(directory, name));
  await fs.rmdir(directory);
}

async function prune(root, project, now = Date.now()) {
  let removed = 0;
  for (const entry of await fs.readdir(root, { withFileTypes: true })) {
    if (!entry.isDirectory() || !entry.name.startsWith('salon-' + project + '-')) continue;
    const directory = path.join(root, entry.name);
    let manifest;
    try {
      if (!(await archiveFiles(directory))) continue;
      const file = path.join(directory, manifestName);
      if ((await regular(file)).size > 32_768) continue;
      manifest = JSON.parse(await fs.readFile(file, 'utf8'));
    } catch {
      continue;
    }
    const timestamp = new Date(manifest.createdAt);
    if (
      manifest.version !== 1 ||
      manifest.project !== project ||
      !Number.isFinite(timestamp.valueOf()) ||
      entry.name !== snapshotId(project, timestamp) ||
      now - timestamp.valueOf() <= retentionMs
    )
      continue;
    try {
      for (const name of files) await regular(path.join(directory, name));
    } catch {
      continue;
    }
    await removeSnapshot(directory);
    removed++;
  }
  return removed;
}

async function databaseChecksums(id) {
  const sql = 'CHECKSUM TABLE ' + checkpoint.join(', ') + ' EXTENDED';
  const rows = (await exec(id, mysql + " --batch --skip-column-names -e '" + sql + "'"))
    .trim()
    .split(/\r?\n/);
  const values = rows.map((row) => row.split('\t')[1]);
  if (values.length !== checkpoint.length || values.some((value) => !/^\d+$/.test(value ?? '')))
    throw new Error('Не вдалося отримати контрольні суми таблиць');
  return values.join(',');
}

const uploadChecksums =
  'cd /volume; test -z "$(find . ! -type f ! -type d -print -quit)"; find . -type f -exec sha256sum {} + | LC_ALL=C sort | sha256sum | cut -d " " -f1';

async function restartApi(id, command, timeoutMs, pollMs) {
  try {
    await command(['start', id], { signal: AbortSignal.timeout(30_000) });
  } catch (error) {
    throw new Error(`Не вдалося запустити API ${id}`, { cause: error });
  }
  const signal = AbortSignal.timeout(timeoutMs);
  let status = 'unknown';
  try {
    while (status !== 'healthy') {
      signal.throwIfAborted();
      status = (
        await command(['container', 'inspect', '--format', apiHealthFormat, id], { signal })
      ).trim();
      if (status === 'missing')
        throw new Error('Для контейнера потрібно налаштувати Docker health-check');
      if (status !== 'healthy') await delay(pollMs, undefined, { signal });
    }
  } catch (error) {
    const detail = signal.aborted
      ? `очікування вичерпано (${timeoutMs / 1000} с, стан ${status})`
      : describeError(error);
    throw new Error(`API ${id} не підтвердив готовність через /api/health · ${detail}`, {
      cause: error,
    });
  }
}

function describeError(error) {
  if (error.code) return 'Системна помилка (' + error.code + ')';
  if (error instanceof SyntaxError) return 'Некоректний формат маніфесту';
  return error.message;
}

async function withApiPaused(
  api,
  copy,
  { command = docker, timeoutMs = apiHealthTimeoutMs, pollMs = 1000 } = {},
) {
  let copyError;
  try {
    if (api.length) await command(['stop', ...api]);
    await copy();
  } catch (error) {
    copyError = error;
  }

  const recovered = await Promise.allSettled(
    api.map((id) => restartApi(id, command, timeoutMs, pollMs)),
  );
  const recoveryErrors = recovered
    .filter((result) => result.status === 'rejected')
    .map((result) => result.reason);
  if (recoveryErrors.length) {
    const errors = copyError ? [copyError, ...recoveryErrors] : recoveryErrors;
    throw new AggregateError(errors, errors.map(describeError).join(' · '));
  }
  if (copyError) throw copyError;
}

async function backup(project, root) {
  checkProject(project);
  await fs.mkdir(root, { recursive: true });
  return exclusive(root, 'backup-' + project, async () => {
    const { db, volume, schema, api } = await locate(project, false);
    if ((await writers(volume)).some((id) => !api.includes(id)))
      throw new Error('Том має інший активний процес запису');
    const date = new Date();
    const directory = path.join(root, snapshotId(project, date));
    const temporary = path.join(root, '.building-' + randomUUID());
    await fs.mkdir(temporary);
    try {
      await withApiPaused(api, async () => {
        if ((await writers(volume)).length) throw new Error('Запис у том триває');
        const checksums = await databaseChecksums(db);
        const uploads = (await volumeTask(volume, false, uploadChecksums)).trim();
        if (!sha256.test(uploads)) throw new Error('Не вдалося перевірити файли портфоліо');
        await exec(db, dump, {
          output: [
            createGzip(),
            createWriteStream(path.join(temporary, files[0]), { flags: 'wx' }),
          ],
        });
        await volumeTask(volume, false, 'tar -czf - -C /volume .', {
          output: [createWriteStream(path.join(temporary, files[1]), { flags: 'wx' })],
        });
        if (
          (await databaseChecksums(db)) !== checksums ||
          (await volumeTask(volume, false, uploadChecksums)).trim() !== uploads
        )
          throw new Error('Дані змінилися під час копіювання');
        const manifest = {
          version: 1,
          project,
          schema,
          createdAt: date.toISOString(),
          checksums,
          uploads,
          files: {},
        };
        for (const name of files) {
          const target = path.join(temporary, name);
          const { size } = await regular(target);
          if (!size) throw new Error('Створено порожній архів');
          manifest.files[name] = { bytes: size, sha256: await fileDigest(target) };
        }
        await fs.writeFile(
          path.join(temporary, manifestName),
          JSON.stringify(manifest, null, 2) + '\n',
          { flag: 'wx' },
        );
      });
      await fs.rename(temporary, directory);
      await verify(directory);
      return { snapshot: directory, removed: await prune(root, project) };
    } finally {
      for (const name of [...files, manifestName])
        await fs.unlink(path.join(temporary, name)).catch((error) => {
          if (error.code !== 'ENOENT') throw error;
        });
      await fs.rmdir(temporary).catch((error) => {
        if (error.code !== 'ENOENT') throw error;
      });
    }
  });
}

async function restore(directory, project) {
  checkProject(project);
  if (!project.endsWith('-restore-test'))
    throw new Error('Назва цільового проєкту має закінчуватися на -restore-test');
  const manifest = await verify(directory);
  if (project === manifest.project)
    throw new Error('Вихідний і цільовий проєкти мають бути різними');
  const root = path.resolve('backups');
  await fs.mkdir(root, { recursive: true });
  return exclusive(root, 'restore-' + project, async () => {
    const { db, volume, schema, api } = await locate(project, true);
    if (api.length || (await writers(volume)).length)
      throw new Error('Зупиніть процеси, які пишуть у цільове сховище');
    const tableCount = await exec(
      db,
      mysql +
        " --batch --skip-column-names -e 'SELECT COUNT(*) FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE()'",
    );
    const contents = await volumeTask(volume, false, 'find /volume -mindepth 1 -print -quit');
    if (tableCount.trim() !== '0' || contents.trim())
      throw new Error('Відновлення потребує порожньої БД і порожнього тому');
    await exec(db, mysql, {
      input: [createReadStream(path.join(directory, files[0])), createGunzip()],
    });
    await volumeTask(volume, true, 'tar -xzf - -C /volume', {
      input: [createReadStream(path.join(directory, files[1]))],
    });
    if (
      (await databaseChecksums(db)) !== manifest.checksums ||
      (await volumeTask(volume, false, uploadChecksums)).trim() !== manifest.uploads
    )
      throw new Error('Відновлені дані не збігаються з резервною копією');
    return { verified: true, project, schema, tables: checkpoint.length };
  });
}

async function main([action, first, second, ...extra]) {
  if (
    !first ||
    extra.length ||
    !['backup', 'status', 'verify', 'restore'].includes(action) ||
    (action === 'restore' && !second) ||
    (action === 'verify' && second)
  )
    throw new Error(
      'Використання: backup ПРОЄКТ [КАТАЛОГ] | status ПРОЄКТ [КАТАЛОГ] | verify ЗНІМОК | restore ЗНІМОК ПРОЄКТ',
    );
  if (action === 'backup') return backup(first, path.resolve(second ?? 'backups'));
  if (action === 'status') return latestBackup(path.resolve(second ?? 'backups'), first);
  if (action === 'verify') {
    await verify(path.resolve(first));
    return { verified: true };
  }
  return restore(path.resolve(first), second);
}

if (require.main === module) {
  main(process.argv.slice(2))
    .then((result) => console.log(JSON.stringify(result)))
    .catch((error) => {
      console.error(describeError(error));
      process.exitCode = 1;
    });
}

module.exports = { snapshotId, verify, prune, retentionMs, latestBackup, withApiPaused };
