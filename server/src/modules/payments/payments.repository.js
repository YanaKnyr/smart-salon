const { Op, cast, Transaction } = require('sequelize');

const exactId = (id) => ({ [Op.eq]: cast(String(id), 'UNSIGNED') });

function createPaymentsRepository({ sequelize, models: { Appointment, Payment, User, AuditLog } }) {
  return {
    transaction: (work) =>
      sequelize.transaction({ isolationLevel: Transaction.ISOLATION_LEVELS.READ_COMMITTED }, work),
    appointment: (id, transaction, lock = false) =>
      Appointment.findOne({
        attributes: ['id', 'status', 'price', 'clientId'],
        where: { id: exactId(id) },
        transaction,
        lock: lock ? transaction.LOCK.UPDATE : undefined,
      }),
    payment: (id, transaction) =>
      Payment.findOne({ where: { appointmentId: exactId(id) }, transaction }),
    client: (id, transaction, lock = false) =>
      User.findOne({
        attributes: ['discountPercent'],
        where: { id: exactId(id) },
        transaction,
        lock: lock ? transaction.LOCK.UPDATE : undefined,
      }),
    create: (fields, transaction) => Payment.create(fields, { transaction }),
    audit: (entityId, userId, transaction) =>
      AuditLog.create(
        { action: 'payment_create', entity: 'payment', entityId, userId },
        { transaction },
      ),
  };
}

module.exports = { createPaymentsRepository };
