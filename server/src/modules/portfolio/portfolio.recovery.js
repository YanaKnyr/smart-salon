const fs = require('node:fs/promises');
const path = require('node:path');

const uuid = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';
const managedName = new RegExp('^(' + uuid + '(?:-thumb)?\\.webp)(\\.pending-' + uuid + ')?$');
const publicPrefix = '/uploads/portfolio/';
const minimumAgeMs = 60 * 60 * 1000;

async function stat(file) {
  try {
    return await fs.lstat(file, { bigint: true });
  } catch (error) {
    if (error.code === 'ENOENT') return null;
    throw error;
  }
}

const sameFile = (before, after) =>
  after?.isFile() &&
  before.dev === after.dev &&
  before.ino === after.ino &&
  before.size === after.size &&
  before.mtimeNs === after.mtimeNs &&
  before.ctimeNs === after.ctimeNs;

async function directoryNames(directory) {
  const info = await stat(directory);
  if (!info) return [];
  if (!info.isDirectory()) throw new Error('Каталог портфоліо недоступний');
  return fs.readdir(directory);
}

function reconcilePortfolio({
  uploadDir,
  repository,
  apply = false,
  writersStopped = false,
  now = Date.now,
}) {
  if (apply && !writersStopped)
    throw new Error('Перед записом зупиніть усі процеси, які змінюють портфоліо');
  const directory = path.resolve(uploadDir, 'portfolio');

  return repository.withRecoveryLock(async (tx) => {
    const cutoff = BigInt(now() - minimumAgeMs);
    const report = { dryRun: !apply, restore: 0, remove: 0, skipped: 0, missing: 0 };
    const candidates = (await directoryNames(directory)).flatMap((name) => {
      const match = name.match(managedName);
      return match ? [{ name, original: match[1], pending: Boolean(match[2]) }] : [];
    });
    const pendingCounts = new Map();
    for (const { pending, original } of candidates) {
      if (pending) pendingCounts.set(original, (pendingCounts.get(original) ?? 0) + 1);
    }

    async function decide(candidate, info) {
      const { original, pending } = candidate;
      if (!(await repository.references(publicPrefix + original, tx))) return 'remove';
      if (!pending) return null;

      const target = await stat(path.join(directory, original));
      if (!target) return pendingCounts.get(original) === 1 ? 'restore' : 'skipped';

      if (target.isFile() && info.ino !== 0n && target.dev === info.dev && target.ino === info.ino)
        return 'remove';
      return 'skipped';
    }

    for (const candidate of candidates) {
      const file = path.join(directory, candidate.name);
      const info = await stat(file);
      if (!info?.isFile() || info.mtimeMs > cutoff || info.ctimeMs > cutoff) {
        report.skipped++;
        continue;
      }
      const action = await decide(candidate, info);
      if (!action) continue;
      if (action === 'skipped' || !apply) {
        report[action]++;
        continue;
      }

      if ((await decide(candidate, info)) !== action || !sameFile(info, await stat(file))) {
        report.skipped++;
        continue;
      }
      if (action === 'restore') {
        await fs.link(file, path.join(directory, candidate.original));
      }
      await fs.unlink(file);
      report[action]++;
    }

    const references = new Set(await repository.listReferences(tx));
    for (const reference of references) {
      if (!reference.startsWith(publicPrefix)) continue;
      const name = reference.slice(publicPrefix.length);
      const match = name.match(managedName);
      if (!match || match[2]) continue;
      if (!(await stat(path.join(directory, name)))?.isFile()) report.missing++;
    }
    return report;
  });
}

module.exports = { reconcilePortfolio, minimumAgeMs };
