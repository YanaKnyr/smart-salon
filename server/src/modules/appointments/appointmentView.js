const { DateTime } = require('luxon');
const { zone } = require('../shifts/shiftDates');
const { centsOf } = require('../../utils/money');

function appointmentDateTime(startAt) {
  const local = DateTime.fromJSDate(startAt, { zone }).setLocale('uk');
  const offset = local.getPossibleOffsets().length > 1 ? ' (UTC' + local.toFormat('ZZ') + ')' : '';
  return local.toFormat("dd.MM.yyyy 'о' HH:mm") + offset;
}

function appointmentDto({ id, status, startAt, endAt, price, client, master, items, payment }) {
  return {
    id,
    status,
    startAt,
    endAt,
    price: Number(price),
    isPaid: payment != null,
    client: { id: client.id, firstName: client.firstName, lastName: client.lastName },
    master: { id: master.id, firstName: master.firstName, lastName: `${[...master.lastName][0]}.` },
    items: items.map((item) => ({
      serviceId: item.serviceId,
      name: item.service.name,
      durationMin: item.durationMin,
      price: Number(item.price),
    })),
    payment: payment
      ? {
          subtotal: Number(payment.subtotal),
          discountPercent: Number(payment.discountPercent),
          amount: Number(payment.amount),
          method: payment.method,
          paidAt: payment.paidAt,
        }
      : null,
  };
}

function staffAppointmentDto(visit, role) {
  const dto = appointmentDto(visit);
  const times = { actualStartAt: visit.actualStartAt, actualEndAt: visit.actualEndAt };
  if (role === 'admin') {
    const payment = dto.payment
      ? {
          ...dto.payment,
          discountAmount: (centsOf(visit.payment.subtotal) - centsOf(visit.payment.amount)) / 100,
        }
      : null;
    return {
      ...dto,
      ...times,
      payment,
      master: { ...dto.master, lastName: visit.master.lastName },
    };
  }
  return {
    id: dto.id,
    status: dto.status,
    startAt: dto.startAt,
    endAt: dto.endAt,
    ...times,
    client: { firstName: dto.client.firstName, lastName: dto.client.lastName },
    items: dto.items.map(({ name, durationMin }) => ({ name, durationMin })),
  };
}

module.exports = { appointmentDateTime, appointmentDto, staffAppointmentDto };
