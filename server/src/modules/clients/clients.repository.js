const { Op, cast } = require('sequelize');
const { contactSearch } = require('../../utils/contactSearch');
const { saveUser } = require('../../utils/userConflicts');

function createClientsRepository({ sequelize, models: { User, Appointment, AuditLog } }) {
  const contactColumns = [
    'id',
    'firstName',
    'lastName',
    'phone',
    'email',
    'discountPercent',
    'passwordHash',
    'isActive',
  ];
  const whereId = (id) => ({ id: { [Op.eq]: cast(String(id), 'UNSIGNED') }, role: 'client' });
  return {
    transaction: (work) => sequelize.transaction(work),
    async list(q, offset, limit) {
      const { rows, count } = await User.findAndCountAll({
        where: { role: 'client', ...(q && contactSearch(q)) },
        attributes: contactColumns,
        order: [
          ['lastName', 'ASC'],
          ['firstName', 'ASC'],
          ['id', 'ASC'],
        ],
        offset,
        limit,
      });
      const visits = rows.length
        ? await Appointment.count({
            where: {
              status: 'done',
              clientId: { [Op.in]: rows.map(({ id }) => cast(String(id), 'UNSIGNED')) },
            },
            group: ['clientId'],
          })
        : [];
      const counts = new Map(visits.map(({ clientId, count }) => [String(clientId), count]));
      return { rows, count, counts };
    },
    find: (id, transaction) =>
      User.findOne({
        where: whereId(id),
        attributes: contactColumns,
        transaction,
        lock: transaction?.LOCK.UPDATE,
      }),
    create: (fields, transaction) =>
      saveUser(() => User.create({ ...fields, role: 'client' }, { transaction })),
    async update(client, fields, transaction) {
      await saveUser(() => User.update(fields, { where: whereId(client.id), transaction }));
      client.set(fields);
    },
    audit: (action, entityId, userId, transaction) =>
      AuditLog.create({ action, entity: 'user', entityId, userId }, { transaction }),
  };
}

module.exports = { createClientsRepository };
