const { Op, Transaction, cast } = require('sequelize');

const exactId = (id) => ({ [Op.eq]: cast(String(id), 'UNSIGNED') });

function createShiftsRepository({ sequelize, models: { User, WorkShift, AuditLog } }) {
  function inRange(masterId, from, to) {
    return { masterId: exactId(masterId), workDate: { [Op.between]: [from, to] } };
  }

  return {
    forBookingDate: (masterIds, date, transaction) =>
      WorkShift.findAll({
        attributes: ['masterId', 'workDate', 'startTime', 'endTime'],
        where: {
          masterId: { [Op.in]: masterIds.map((id) => cast(String(id), 'UNSIGNED')) },
          workDate: date,
          type: 'working',
        },
        order: [['masterId', 'ASC']],
        transaction,
      }),
    transaction(work, readOnly = false) {
      return sequelize.transaction(
        {
          isolationLevel: readOnly
            ? Transaction.ISOLATION_LEVELS.REPEATABLE_READ
            : Transaction.ISOLATION_LEVELS.READ_COMMITTED,
        },
        work,
      );
    },
    findMaster: (id, transaction) =>
      User.findOne({
        attributes: ['id', 'isActive'],
        where: { id: exactId(id), role: 'master' },
        transaction,
      }),
    findShift: (id, transaction) => WorkShift.findOne({ where: { id: exactId(id) }, transaction }),
    list(masterId, from, to, offset, limit) {
      return WorkShift.findAndCountAll({
        where: inRange(masterId, from, to),
        order: [['workDate', 'ASC']],
        offset,
        limit,
      });
    },
    shiftsInRange: (masterId, from, to, transaction) =>
      WorkShift.findAll({
        where: inRange(masterId, from, to),
        transaction,
      }),
    create: (values, transaction) => WorkShift.create(values, { transaction }),
    update: (id, values, transaction) =>
      WorkShift.update(values, {
        where: { id: exactId(id) },
        transaction,
      }),
    remove: (id, transaction) => WorkShift.destroy({ where: { id: exactId(id) }, transaction }),
    audit: (action, id, actorId, transaction) =>
      AuditLog.create(
        {
          action,
          entity: 'shift',
          entityId: id,
          userId: actorId,
        },
        { transaction },
      ),
  };
}

module.exports = { createShiftsRepository };
