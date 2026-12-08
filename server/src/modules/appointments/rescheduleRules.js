const { AppError } = require('../../utils/AppError');
const { canChangeAppointment } = require('./bookingWindow');

function checkOwner(appointment, actor) {
  if (!appointment) throw new AppError(404, 'NOT_FOUND', 'Ресурс не знайдено');
  const ownerId = actor.role === 'client' ? appointment.clientId : appointment.masterId;
  if (actor.role !== 'admin' && String(ownerId) !== String(actor.id)) {
    throw new AppError(403, 'FORBIDDEN', 'Недостатньо прав для цієї дії');
  }
}

function changeMaster(appointment, requestedMaster, role) {
  const original = String(appointment.masterId);
  const target = requestedMaster ?? original;
  if (role === 'client' && target !== original) {
    throw new AppError(400, 'VALIDATION', 'Перевірте введені дані', {
      masterId: 'Клієнт може перенести запис лише до того самого майстра',
    });
  }
  return target;
}

function checkChangeAllowed(appointment, role, timestamp, config) {
  if (appointment.status !== 'planned') {
    throw new AppError(409, 'INVALID_TRANSITION', 'Змінити можна лише запланований запис');
  }
  if (!canChangeAppointment(appointment.startAt, timestamp, role, config)) {
    throw new AppError(
      409,
      'TOO_LATE',
      'Скасувати чи перенести запис можна не пізніше ніж за ' +
        config.CANCEL_MIN_HOURS +
        ' години до початку. Зверніться до адміністратора',
    );
  }
}

async function rescheduleServices(appointments, catalog, id, transaction, lock = false) {
  const snapshots = await appointments.snapshots(id, transaction);
  if (!snapshots.length) return null;
  const serviceIds = snapshots.map(({ serviceId }) => serviceId);
  const active = await catalog.findActiveServices(serviceIds, transaction, lock);
  if (active.length !== serviceIds.length) return null;
  return {
    serviceIds,
    durationMinutes: snapshots.reduce((sum, item) => sum + item.durationMin, 0),
  };
}

module.exports = { checkOwner, changeMaster, checkChangeAllowed, rescheduleServices };
