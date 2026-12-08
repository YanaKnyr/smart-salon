const { Op, cast } = require('sequelize');

const idWhere = (id) => ({ [Op.eq]: cast(String(id), 'UNSIGNED') });
const dueWhere = (flag, now, end) => ({
  status: 'planned',
  [flag]: false,
  startAt: { [Op.gt]: now, [Op.lte]: end },
});

function createNotificationsRepository({ Notification, Appointment }) {
  function save(type, appointment, message, transaction) {
    return Notification.create(
      {
        userId: appointment.clientId,
        appointmentId: appointment.id,
        type,
        message,
      },
      { transaction },
    );
  }
  return {
    save,
    cancellation: (appointment, message, tx) => save('cancellation', appointment, message, tx),
    confirmation: (appointment, message, tx) => save('confirmation', appointment, message, tx),
    list: (userId, type, offset, limit) =>
      Notification.findAndCountAll({
        attributes: ['id', 'appointmentId', 'type', 'message', 'isRead', 'createdAt'],
        where: { userId: idWhere(userId), ...(type && { type }) },
        order: [
          ['createdAt', 'DESC'],
          ['id', 'DESC'],
        ],
        offset,
        limit,
      }),
    async readOne(userId, id) {
      const where = { userId: idWhere(userId), id: idWhere(id) };
      const [updated] = await Notification.update(
        { isRead: true },
        { where: { ...where, isRead: false } },
      );
      return updated > 0 || Boolean(await Notification.findOne({ where, attributes: ['id'] }));
    },
    readAll: (userId) =>
      Notification.update({ isRead: true }, { where: { userId: idWhere(userId), isRead: false } }),
    mailDetails: (id, transaction) =>
      Appointment.findOne({
        attributes: ['id', 'startAt', 'price'],
        where: { id: idWhere(id) },
        transaction,
        include: [
          { association: 'client', attributes: ['firstName', 'lastName', 'email'] },
          { association: 'master', attributes: ['firstName', 'lastName'] },
          {
            association: 'items',
            attributes: ['appointmentId', 'position'],
            separate: true,
            order: [['position', 'ASC']],
            include: [{ association: 'service', attributes: ['name'] }],
          },
        ],
      }),
    due: (flag, now, end) =>
      Appointment.findAll({
        attributes: ['id'],
        where: dueWhere(flag, now, end),
        order: [
          ['startAt', 'ASC'],
          ['id', 'ASC'],
        ],
      }),
    async claimReminder(id, flag, now, end, transaction) {
      const [updated] = await Appointment.update(
        { [flag]: true },
        {
          where: { id: idWhere(id), ...dueWhere(flag, now, end) },
          transaction,
        },
      );
      if (!updated) return null;
      return Appointment.findOne({
        attributes: ['id', 'clientId', 'startAt'],
        where: { id: idWhere(id) },
        transaction,
      });
    },
  };
}

module.exports = { createNotificationsRepository };
