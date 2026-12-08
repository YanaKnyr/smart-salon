'use strict';

const path = require('node:path');
const { readdir } = require('node:fs/promises');
const { execFileSync } = require('node:child_process');
const bcrypt = require('bcrypt');
const { DateTime } = require('luxon');
const { Op, QueryTypes } = require('sequelize');
const { loadConfig } = require('../src/config');
const { createSequelize } = require('../src/db/sequelize');
const { defineModels } = require('../src/db/models');
const authSchemas = require('../src/modules/auth/auth.schemas');
const catalogSchemas = require('../src/modules/catalog/catalog.schemas');
const { shiftBounds, zone } = require('../src/modules/shifts/shiftDates');
const { paymentAmounts } = require('../src/modules/payments/payments.service');
const { createMaterialsRepository } = require('../src/modules/materials/materials.repository');
const { createMaterialsService } = require('../src/modules/materials/materials.service');
const { centsOf, decimal } = require('../src/utils/money');
const { verify } = require('../../ops/backup');
const { historyDays, upcomingDays, workType, visitPlans, readyStart } = require('./demoSchedule');
const { loadPhotos, savePhoto, discardPhotos } = require('./demoPortfolio');
const { catalog, team, legacyMasterCount } = require('./demoCatalog');

const schema = 'smart_salon_demo';
const seedAction = 'demo_seed_v1';

const materials = [
  ['База для гель-лаку', 120],
  ['Засіб для зняття покриття', 300],
  ['Шампунь', 700],
  ['Фарба для брів', 60],
  ['Очищувальний засіб', 400],
  ['Зволожувальна маска', 240],
];
const clients = [
  ['Ірина', 'Лисенко', 'iryna', 10],
  ['Назар', 'Романюк', 'nazar', 0],
  ['Леся', 'Ткаченко', 'lesia', 5],
  ['Оксана', 'Кравець', 'oksana', 0],
  ['Соломія', 'Климчук', 'solomiia', 15],
  ['Вікторія', 'Гринь', 'viktoriia', 0],
  ['Юлія', 'Левченко', 'yuliia', 5],
  ['Андрій', 'Савчук', 'andrii', 0],
  ['Дарина', 'Поліщук', 'daryna', 0],
  ['Наталія', 'Білик', 'nataliia', 10],
  ['Олег', 'Мороз', 'oleh', 0],
  ['Катерина', 'Петренко', 'kateryna', 0],
];

function docker(...args) {
  return execFileSync('docker', args, {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'ignore'],
  }).trim();
}

function assertLocalDatabase(project, port) {
  const contextHost = docker('context', 'inspect', '--format', '{{.Endpoints.docker.Host}}');
  const local = /^(?:unix:\/\/\/|npipe:\/\/\/\/\.\/pipe\/)/;
  if (!local.test(contextHost) || (process.env.DOCKER_HOST && !local.test(process.env.DOCKER_HOST)))
    throw new Error('Для seed потрібен локальний Docker Engine');

  function service(name) {
    const ids = docker(
      'ps',
      '--filter',
      'label=com.docker.compose.project=' + project,
      '--filter',
      'label=com.docker.compose.service=' + name,
      '--format',
      '{{.ID}}',
    )
      .split(/\s+/)
      .filter(Boolean);
    if (ids.length !== 1) throw new Error('Потрібен один запущений демосервіс ' + name);
    const [container] = JSON.parse(docker('inspect', ids[0]));
    if (container.Config.Labels['com.smart-salon.purpose'] !== 'demo-fixtures')
      throw new Error('У демосервісу немає обов’язкової мітки ' + name);
    return container;
  }
  const db = service('db');
  const bindings = db.NetworkSettings.Ports['3306/tcp'];
  const exposedOnDemoPort =
    bindings?.length === 1 &&
    bindings[0].HostIp === '127.0.0.1' &&
    bindings[0].HostPort === String(port);
  if (
    !db.Mounts.some(
      (mount) =>
        mount.Type === 'volume' &&
        mount.Name === project + '_db_data' &&
        mount.Destination === '/var/lib/mysql',
    ) ||
    !db.Config.Env.includes('MYSQL_DATABASE=' + schema) ||
    !db.Config.Env.includes('MYSQL_USER=' + schema) ||
    !exposedOnDemoPort
  )
    throw new Error('MySQL не відповідає мітці чи параметрам локального демостенда');
  const api = service('api');
  if (
    !['NODE_ENV=development', 'DB_NAME=' + schema, 'DB_USER=' + schema, 'DB_HOST=db'].every(
      (value) => api.Config.Env.includes(value),
    ) ||
    !api.Mounts.some(
      (mount) =>
        mount.Type === 'volume' &&
        mount.Name === project + '_uploads' &&
        mount.Destination === '/app/uploads' &&
        mount.RW,
    )
  )
    throw new Error('API має використовувати власну демобазу і власний том uploads');
  return api.Id;
}

async function requireBackup(project, directory) {
  if (!directory) throw new Error('Вкажіть каталог перевіреної резервної копії демопроєкту');
  const manifest = await verify(path.resolve(directory));
  const age = Date.now() - Date.parse(manifest.createdAt);
  if (manifest.project !== project || manifest.schema !== schema || age < 0 || age > 86_400_000)
    throw new Error('Потрібна резервна копія цього демопроєкту віком до 24 годин');
}

async function checkSchema(sequelize) {
  const [identity] = await sequelize.query('SELECT DATABASE() AS name, VERSION() AS version', {
    type: QueryTypes.SELECT,
  });
  if (identity.name !== schema || !/^8\.4\./.test(identity.version))
    throw new Error('Демодані потребують MySQL 8.4 та окремої схеми ' + schema);
  const migrations = (await readdir(path.resolve(__dirname, '../src/db/migrations')))
    .filter((name) => name.endsWith('.js'))
    .sort();
  const applied = await sequelize.query('SELECT name FROM SequelizeMeta ORDER BY name', {
    type: QueryTypes.SELECT,
  });
  if (migrations.join('\n') !== applied.map(({ name }) => name).join('\n'))
    throw new Error('Дочекайтеся запуску демо-API й застосування всіх міграцій');
}

const sameId = (a, b) => String(a) === String(b);
const fullDate = (day) => day.toISODate();
const fixtureEmail = (handle) => 'demo.' + handle + '@example.test';

async function seed(sequelize, config, masterHash, clientHash, api, photoAssets, saved) {
  const models = defineModels(sequelize);
  const report = { created: {}, existing: {}, skipped: {} };
  const count = (state, kind, amount = 1) => {
    if (amount) report[state][kind] = (report[state][kind] ?? 0) + amount;
  };

  await sequelize.transaction(async (transaction) => {
    const {
      User,
      ServiceCategory,
      Service,
      MasterService,
      WorkShift,
      Material,
      ServiceMaterial,
      MaterialMovement,
      Appointment,
      AppointmentItem,
      Payment,
      PortfolioPhoto,
      AuditLog,
    } = models;
    const options = { transaction };
    const locked = { ...options, lock: transaction.LOCK.UPDATE };
    const admin = await User.findOne({
      where: { role: 'admin', isActive: true },
      order: [['id', 'ASC']],
      ...locked,
    });
    if (!admin) throw new Error('У демостенді має бути активний адміністратор');
    const now = DateTime.now().setZone(zone);
    const today = now.startOf('day');
    const firstDay = today.minus({ days: historyDays });
    const marker = (kind, index) =>
      AuditLog.findOne({
        where: { action: seedAction, entity: kind + '.' + index },
        ...options,
      });
    const remember = (kind, index, entityId) =>
      AuditLog.create(
        { userId: admin.id, action: seedAction, entity: kind + '.' + index, entityId },
        options,
      );

    async function owned(model, kind, index, where, values, accepts = (row) => row.isActive) {
      const entry = await marker(kind, index);
      if (entry) {
        const row = await model.findByPk(entry.entityId, locked);
        const accepted = row && accepts(row);
        count(accepted ? 'existing' : 'skipped', kind);
        return accepted ? { row, created: false } : null;
      }
      if (await model.findOne({ where, ...options })) {
        count('skipped', kind);
        return null;
      }
      const row = await model.create(values, options);
      await remember(kind, index, row.id);
      count('created', kind);
      return { row, created: true };
    }

    async function link(model, kind, where, values = {}) {
      if (await model.findOne({ where, ...options })) count('existing', kind);
      else {
        await model.create({ ...where, ...values }, options);
        count('created', kind);
      }
    }

    async function addPhoto(masterId, kind, key, image, sortOrder, total) {
      const entry = await marker(kind, key);
      if (entry || total >= 50) {
        const photo = entry && (await PortfolioPhoto.findByPk(entry.entityId, options));
        count(photo && sameId(photo.masterId, masterId) ? 'existing' : 'skipped', kind);
        return false;
      }
      const files = savePhoto(api, image);
      saved.push(files);
      if (kind === 'portraits' && total) {
        await PortfolioPhoto.increment('sortOrder', { where: { masterId }, ...options });
      }
      const photo = await PortfolioPhoto.create({ masterId, ...files, sortOrder }, options);
      await remember(kind, key, photo.id);
      count('created', kind);
      return true;
    }

    async function person(role, index, name, handle, passwordHash, fields = {}) {
      const [firstName, lastName] = name;
      const phone = '+380' + String((role === 'master' ? 101 : 201) + index).padStart(9, '0');
      const email = fixtureEmail(handle);
      const contacts = { firstName, lastName, phone, email };
      for (const [key, value] of Object.entries(contacts)) authSchemas.userFields[key].parse(value);
      return (
        await owned(
          User,
          role + 's',
          index,
          { [Op.or]: [{ phone }, { email }] },
          {
            ...contacts,
            role,
            passwordHash,
            mustChangePassword: role === 'master',
            createdAt: firstDay.minus({ days: 2 + (index % 7) }).toJSDate(),
            ...fields,
          },
          (row) => row.role === role && row.isActive && row.email === email && row.phone === phone,
        )
      )?.row;
    }

    async function shift(masterId, day, type, hours) {
      const workDate = fullDate(day);
      const where = { masterId, workDate };
      const current = await WorkShift.findOne({ where, ...options });
      if (current) {
        count('existing', 'shifts');
        return current;
      }
      const startTime = type === 'working' ? hours[0] : null;
      const endTime = type === 'working' ? hours[1] : null;
      const dayStart = day.toJSDate();
      const dayEnd = day.plus({ days: 1 }).toJSDate();
      const bounds = startTime ? shiftBounds(workDate, startTime, endTime) : null;
      const planned = await Appointment.findAll({
        where: {
          masterId,
          status: 'planned',
          startAt: { [Op.lt]: dayEnd },
          endAt: { [Op.gt]: dayStart },
        },
        ...options,
      });
      if (
        planned.some((visit) => !bounds || visit.startAt < bounds.start || visit.endAt > bounds.end)
      ) {
        count('skipped', 'shifts');
        return null;
      }
      count('created', 'shifts');
      return WorkShift.create({ ...where, type, startTime, endTime }, options);
    }

    const stock = [];
    for (const [index, [name, quantity]] of materials.entries()) {
      const asset = await owned(Material, 'materials', index, { name }, { name, unit: 'мл' });
      stock[index] = asset?.row;
      if (!asset) continue;
      for (let week = firstDay.startOf('week'); week <= today; week = week.plus({ weeks: 1 })) {
        const key = fullDate(week) + '.' + index;
        if (await marker('receipts', key)) {
          count('existing', 'receipts');
          continue;
        }
        const receipt = await MaterialMovement.create(
          {
            materialId: asset.row.id,
            userId: admin.id,
            type: 'receipt',
            quantity,
            createdAt: week.toJSDate(),
          },
          options,
        );
        await asset.row.increment('stockQty', { by: quantity, ...options });
        await remember('receipts', key, receipt.id);
        count('created', 'receipts');
      }
    }

    const masters = [];
    for (const [index, { master }] of team.entries()) {
      masters[index] = await person('master', index, master, 'master.' + (index + 1), masterHash, {
        bio: master[2],
      });
    }
    const services = [];
    for (const [index, group] of catalog.entries()) {
      const category = await owned(
        ServiceCategory,
        'categories',
        index,
        { name: group.name },
        { name: group.name },
      );
      services[index] = [];
      for (const [
        serviceIndex,
        [name, price, durationMin, description, norms],
      ] of group.services.entries()) {
        if (!category) {
          count('skipped', 'services');
          continue;
        }
        const where = { name, categoryId: category.row.id };
        const fields = catalogSchemas.service.parse({ ...where, price, durationMin, description });
        const result = await owned(
          Service,
          'services',
          index + '.' + serviceIndex,
          where,
          { ...fields, price: decimal(fields.price) },
          (row) => row.isActive && sameId(row.categoryId, category.row.id),
        );
        if (!result) continue;
        const service = result.row;
        services[index][serviceIndex] = service;
        for (const [materialIndex, quantityPerService] of norms) {
          if (!stock[materialIndex]) count('skipped', 'norms');
          else
            await link(
              ServiceMaterial,
              'norms',
              { serviceId: service.id, materialId: stock[materialIndex].id },
              { quantityPerService },
            );
        }
      }
    }
    for (const [index, { category, serviceIndexes }] of team.entries()) {
      const master = masters[index];
      if (!master) continue;
      const masterId = master.id;
      const assigned = serviceIndexes
        ? serviceIndexes.map((serviceIndex) => services[category][serviceIndex])
        : services[category];
      for (const service of assigned) {
        if (service) await link(MasterService, 'assignments', { masterId, serviceId: service.id });
      }
      let total = await PortfolioPhoto.count({ where: { masterId }, ...options });
      if (await addPhoto(masterId, 'portraits', index, photoAssets.portraits[index], 0, total)) {
        total++;
      }
      for (const [photoIndex, image] of (photoAssets.work[index] ?? []).entries()) {
        if (await addPhoto(masterId, 'photos', index + '.' + photoIndex, image, total, total)) {
          total++;
        }
      }
    }
    if (masters[3] && services[2][0])
      await link(MasterService, 'assignments', {
        masterId: masters[3].id,
        serviceId: services[2][0].id,
      });

    const people = [];
    for (const [index, [firstName, lastName, handle, discountPercent]] of clients.entries()) {
      people[index] = await person(
        'client',
        index,
        [firstName, lastName],
        'client.' + handle,
        index < 2 ? clientHash : null,
        { discountPercent },
      );
    }

    const inventory = createMaterialsRepository({ sequelize, models });
    async function addVisit(kind, plan, masterIndex, day, work) {
      const entry = await marker(kind, plan.key);
      if (entry) {
        const existing = await Appointment.findByPk(entry.entityId, options);
        count(existing ? 'existing' : 'skipped', kind);
        return existing;
      }
      const master = masters[masterIndex];
      const client = people[plan.client];
      const items = plan.services.map((index) => services[masterIndex][index]);
      if (!client || items.some((item) => !item)) {
        count('skipped', kind);
        return null;
      }
      const startAt = plan.startAt;
      const endAt = new Date(
        startAt.getTime() + items.reduce((sum, item) => sum + item.durationMin, 0) * 60_000,
      );
      const bounds = shiftBounds(fullDate(day), work.startTime, work.endTime);
      const conflict = await Appointment.findOne({
        where: {
          [Op.or]: [{ masterId: master.id }, { clientId: client.id }],
          status: { [Op.ne]: 'cancelled' },
          startAt: { [Op.lt]: endAt },
          endAt: { [Op.gt]: startAt },
        },
        ...options,
      });
      if (
        startAt < bounds.start ||
        endAt > bounds.end ||
        conflict ||
        (plan.status === 'done' && endAt.getTime() + 300_000 > now.toMillis())
      ) {
        count('skipped', kind);
        return null;
      }
      const completed = plan.status === 'done';
      const price = decimal(items.reduce((sum, item) => sum + centsOf(item.price), 0));
      if (completed) {
        const norms = await ServiceMaterial.findAll({
          where: { serviceId: items.map(({ id }) => id) },
          ...options,
        });
        if (
          norms.some(
            ({ materialId }) =>
              !stock.some((material) => material && sameId(material.id, materialId)),
          )
        ) {
          count('skipped', kind);
          return null;
        }
      }
      const appointment = await Appointment.create(
        {
          clientId: client.id,
          masterId: master.id,
          startAt,
          endAt,
          status: plan.status,
          actualStartAt: completed ? startAt : null,
          actualEndAt: completed ? endAt : null,
          price,
          reminder24Sent: true,
          reminder1Sent: true,
          createdAt: new Date(Math.min(now.toMillis(), startAt.getTime() - 86_400_000)),
        },
        options,
      );
      await AppointmentItem.bulkCreate(
        items.map((item, index) => ({
          appointmentId: appointment.id,
          serviceId: item.id,
          position: index + 1,
          price: item.price,
          durationMin: item.durationMin,
        })),
        options,
      );
      if (completed) {
        const historicalInventory = {
          ...inventory,
          movement: (values, tx) => inventory.movement({ ...values, createdAt: endAt }, tx),
        };
        await createMaterialsService({ repository: historicalInventory, config }).writeOff(
          appointment.id,
          master.id,
          transaction,
        );
      }
      if (plan.method) {
        await Payment.create(
          {
            ...paymentAmounts(price, client.discountPercent),
            method: plan.method,
            appointmentId: appointment.id,
            adminId: admin.id,
            paidAt: new Date(endAt.getTime() + 5 * 60_000),
          },
          options,
        );
        count('created', 'payments');
      }
      await remember(kind, plan.key, appointment.id);
      count('created', kind);
      count('created', plan.status);
      return appointment;
    }

    for (
      let day = firstDay;
      day <= today.plus({ days: upcomingDays });
      day = day.plus({ days: 1 })
    ) {
      for (const [index, { hours }] of team.entries()) {
        if (!masters[index] || (index >= legacyMasterCount && day < today)) continue;
        const work = await shift(masters[index].id, day, workType(day, index), hours);
        if (index >= legacyMasterCount || work?.type !== 'working') continue;

        for (const plan of visitPlans(
          day,
          index,
          work,
          now,
          people.length,
          config.BOOKING_MIN_LEAD_MINUTES,
        ))
          await addVisit('visits', plan, index, day, work);

        if (day.equals(today) && !report.presentationVisit) {
          let visit;
          for (let cutoff = now; !visit;) {
            const startAt = readyStart(today, work, cutoff);
            if (!startAt) break;
            visit = await addVisit(
              'presentation',
              { key: fullDate(today), startAt, status: 'planned', client: 2, services: [1] },
              index,
              day,
              work,
            );
            cutoff = DateTime.fromJSDate(startAt, { zone }).minus({ minutes: 15 });
          }
          if (visit?.status === 'planned' && visit.startAt <= now.toJSDate())
            report.presentationVisit = {
              id: String(visit.id),
              masterId: String(visit.masterId),
              startAt: visit.startAt,
            };
        }
      }
    }
  });

  return report;
}

async function main() {
  const env = process.env;
  const project = env.DEMO_SEED_TARGET;
  if (
    !/^[a-z0-9][a-z0-9_-]{0,62}$/.test(project ?? '') ||
    project === 'smart-salon' ||
    env.NODE_ENV !== 'development' ||
    env.DB_NAME !== schema ||
    env.DB_USER !== schema ||
    !env.DB_PASSWORD ||
    !/^\d{1,5}$/.test(env.DEMO_MYSQL_PORT ?? '')
  )
    throw new Error('Задайте окремі DEMO_* і DB_* для локального демостенда');
  const port = Number(env.DEMO_MYSQL_PORT);
  if (port < 1 || port > 65535) throw new Error('Некоректний локальний порт демо-MySQL');
  if (process.argv.length !== 3) throw new Error('Передайте рівно один каталог копії демо-БД');
  await requireBackup(project, process.argv[2]);
  const api = assertLocalDatabase(project, port);
  const masterPassword = authSchemas.password.safeParse(env.DEMO_MASTER_PASSWORD);
  const clientPassword = authSchemas.password.safeParse(env.DEMO_CLIENT_PASSWORD);
  if (
    !masterPassword.success ||
    !clientPassword.success ||
    masterPassword.data === clientPassword.data
  )
    throw new Error('Задайте два різні демопаролі, які відповідають правилам застосунку');
  const config = loadConfig({
    NODE_ENV: 'development',
    DB_HOST: '127.0.0.1',
    DB_PORT: env.DEMO_MYSQL_PORT,
    DB_NAME: schema,
    DB_USER: schema,
    DB_PASSWORD: env.DB_PASSWORD,
    JWT_SECRET: env.JWT_SECRET,
    BCRYPT_ROUNDS: env.BCRYPT_ROUNDS,
    BOOKING_MIN_LEAD_MINUTES: env.BOOKING_MIN_LEAD_MINUTES,
  });
  const sequelize = createSequelize(config);
  try {
    await checkSchema(sequelize);
    const [masterHash, clientHash] = await Promise.all([
      bcrypt.hash(masterPassword.data, config.BCRYPT_ROUNDS),
      bcrypt.hash(clientPassword.data, config.BCRYPT_ROUNDS),
    ]);
    const photoAssets = await loadPhotos();
    const saved = [];
    let result;
    try {
      result = await seed(sequelize, config, masterHash, clientHash, api, photoAssets, saved);
    } catch (error) {
      if (saved.length) {
        try {
          const rows = await sequelize.query(
            'SELECT file_path FROM portfolio_photos WHERE file_path IN (:paths)',
            {
              replacements: { paths: saved.map((photo) => photo.filePath) },
              type: QueryTypes.SELECT,
            },
          );
          const attached = new Set(rows.map((row) => row.file_path));
          discardPhotos(
            api,
            saved.filter((photo) => !attached.has(photo.filePath)),
          );
        } catch {
          console.error('Не вдалося перевірити очищення нових демофото.');
        }
      }
      throw error;
    }
    console.log(JSON.stringify({ project, schema, ...result }, null, 2));
  } finally {
    await sequelize.close();
  }
}

main().catch((error) => {
  const safe = error.constructor === Error && !error.code && !error.cmd && !error.sql;
  console.error(
    safe
      ? error.message
      : 'Демонаповнення перервано. Перевірте міграції, файл середовища та резервну копію.',
  );
  process.exitCode = 1;
});
