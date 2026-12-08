const { Op, cast } = require('sequelize');
const { contactSearch } = require('../../utils/contactSearch');

const exactId = (id) => ({ [Op.eq]: cast(String(id), 'UNSIGNED') });

const viewIncludes = [
  { association: 'client', attributes: ['id', 'firstName', 'lastName'] },
  { association: 'master', attributes: ['id', 'firstName', 'lastName'] },
  {
    association: 'items',
    attributes: ['id', 'appointmentId', 'serviceId', 'durationMin', 'price', 'position'],
    separate: true,
    order: [['position', 'ASC']],
    include: [{ association: 'service', attributes: ['name'] }],
  },
  {
    association: 'payment',
    attributes: ['subtotal', 'discountPercent', 'amount', 'method', 'paidAt'],
  },
];

function createAppointmentsRepository({ Appointment, AppointmentItem, AuditLog, User }) {
  return {
    activeClient: (id, transaction) =>
      User.findOne({
        attributes: ['id'],
        where: { id: exactId(id), role: 'client', isActive: true },
        transaction,
      }),
    create: (values, transaction) => Appointment.create(values, { transaction }),
    createItems: (items, transaction) => AppointmentItem.bulkCreate(items, { transaction }),
    find: (id, transaction, lock = false) =>
      Appointment.findOne({
        attributes: ['id', 'clientId', 'masterId', 'status', 'startAt'],
        where: { id: exactId(id) },
        transaction,
        lock: lock ? transaction.LOCK.UPDATE : undefined,
      }),
    listOwn: (clientId, offset, limit, transaction) =>
      Appointment.findAndCountAll({
        where: { clientId: exactId(clientId) },
        include: viewIncludes,
        order: [
          ['startAt', 'DESC'],
          ['id', 'DESC'],
        ],
        offset,
        limit,
        transaction,
      }),
    listAdmin({ q, status, masterId, start, end, order }, offset, limit, transaction) {
      const startAt = { ...(start && { [Op.gte]: start }), ...(end && { [Op.lt]: end }) };
      const [client, ...rest] = viewIncludes;
      return Appointment.findAndCountAll({
        where: {
          ...(status && { status }),
          ...(masterId && { masterId: exactId(masterId) }),
          ...((start || end) && { startAt }),
        },
        include: q ? [{ ...client, where: contactSearch(q) }, ...rest] : viewIncludes,
        order: [
          ['startAt', order],
          ['id', order],
        ],
        offset,
        limit,
        transaction,
      });
    },
    schedule: (masterId, start, end, transaction) =>
      Appointment.findAll({
        where: {
          masterId: exactId(masterId),
          startAt: { [Op.lt]: end },
          endAt: { [Op.gt]: start },
        },
        include: viewIncludes,
        order: [
          ['startAt', 'ASC'],
          ['id', 'ASC'],
        ],
        transaction,
      }),
    setStatus: (id, values, transaction) =>
      Appointment.update(values, { where: { id: exactId(id) }, transaction }),
    snapshots: (id, transaction) =>
      AppointmentItem.findAll({
        attributes: ['serviceId', 'durationMin'],
        where: { appointmentId: exactId(id) },
        transaction,
      }),
    move: (id, values, transaction) =>
      Appointment.update(values, {
        where: { id: exactId(id), status: 'planned' },
        transaction,
      }),
    view: (id, transaction) =>
      Appointment.findOne({
        where: { id: exactId(id) },
        include: viewIncludes,
        transaction,
      }),
    audit: (action, id, actorId, transaction) =>
      AuditLog.create(
        { action, entity: 'appointment', entityId: id, userId: actorId },
        { transaction },
      ),
    occupiedInRange: (masterIds, start, end, transaction, excludedId) =>
      Appointment.findAll({
        attributes: ['id', 'masterId', 'startAt', 'endAt'],
        where: {
          ...(excludedId && { id: { [Op.ne]: cast(String(excludedId), 'UNSIGNED') } }),
          masterId: { [Op.in]: masterIds.map((id) => cast(String(id), 'UNSIGNED')) },
          status: { [Op.ne]: 'cancelled' },
          startAt: { [Op.lt]: end },
          endAt: { [Op.gt]: start },
        },
        order: [
          ['masterId', 'ASC'],
          ['startAt', 'ASC'],
        ],
        transaction,
      }),
    plannedInRange: (masterId, start, end, transaction) =>
      Appointment.findAll({
        attributes: ['id', 'clientId', 'startAt', 'endAt'],
        where: {
          masterId: exactId(masterId),
          status: 'planned',
          startAt: { [Op.gte]: start, [Op.lt]: end },
        },
        order: [
          ['startAt', 'ASC'],
          ['id', 'ASC'],
        ],
        transaction,
      }),
    async cancelPlanned(id, transaction) {
      const [updated] = await Appointment.update(
        { status: 'cancelled' },
        {
          where: { id: exactId(id), status: 'planned' },
          transaction,
        },
      );
      return updated === 1;
    },
  };
}

module.exports = { createAppointmentsRepository };
