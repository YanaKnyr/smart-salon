const { UniqueConstraintError } = require('sequelize');
const { AppError } = require('../../utils/AppError');
const { centsOf, decimal } = require('../../utils/money');

const alreadyPaid = () => new AppError(409, 'ALREADY_PAID', 'Запис уже оплачено');

function paymentAmounts(price, discount) {
  const subtotal = centsOf(price);
  const discountPercent = centsOf(discount);
  const amount = Math.floor((subtotal * (10000 - discountPercent) + 5000) / 10000);
  return {
    subtotal: decimal(subtotal),
    discountPercent: decimal(discountPercent),
    amount: decimal(amount),
  };
}

function amountsDto({ subtotal, discountPercent, amount }) {
  return {
    subtotal: Number(subtotal),
    discountPercent: Number(discountPercent),
    amount: Number(amount),
    discountAmount: (centsOf(subtotal) - centsOf(amount)) / 100,
  };
}

function createPaymentsService(repository) {
  async function quote(id, tx, lock = false) {
    const appointment = await repository.appointment(id, tx, lock);
    if (!appointment) throw new AppError(404, 'NOT_FOUND', 'Запис не знайдено');
    if (appointment.status !== 'done') {
      throw new AppError(409, 'NOT_DONE', 'Оплата можлива лише для виконаного запису');
    }
    if (await repository.payment(id, tx)) throw alreadyPaid();
    const client = await repository.client(appointment.clientId, tx, lock);
    return paymentAmounts(appointment.price, client.discountPercent);
  }

  return {
    async preview(id) {
      return amountsDto(await quote(id));
    },
    async create(id, method, adminId) {
      try {
        return await repository.transaction(async (tx) => {
          const amounts = await quote(id, tx, true);
          const payment = await repository.create(
            { appointmentId: id, ...amounts, method, adminId },
            tx,
          );
          await repository.audit(payment.id, adminId, tx);
          const stored = await repository.payment(id, tx);
          return {
            id: stored.id,
            ...amountsDto(stored),
            method: stored.method,
            paidAt: stored.paidAt,
          };
        });
      } catch (error) {
        if (
          error instanceof UniqueConstraintError &&
          Object.keys(error.fields ?? {}).some(
            (key) =>
              key === 'appointment_id' ||
              key === 'appointmentId' ||
              key.endsWith('uq_payments_appointment'),
          )
        )
          throw alreadyPaid();
        throw error;
      }
    },
  };
}

module.exports = { createPaymentsService, paymentAmounts };
