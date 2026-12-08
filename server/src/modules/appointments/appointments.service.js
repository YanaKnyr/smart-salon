const { UniqueConstraintError } = require('sequelize');
const { AppError } = require('../../utils/AppError');
const { dateInKyiv, dayBounds, shiftBounds } = require('../shifts/shiftDates');
const { bookingWindow, reminderFlags } = require('./bookingWindow');
const { slotGrid } = require('./computeSlots');
const { appointmentDateTime, appointmentDto, staffAppointmentDto } = require('./appointmentView');
const { transitionVisit } = require('./visitStatus');
const { centsOf, decimal } = require('../../utils/money');
const {
  checkOwner,
  changeMaster,
  checkChangeAllowed,
  rescheduleServices,
} = require('./rescheduleRules');

const minute = 60_000;
const validation = (field, message) =>
  new AppError(400, 'VALIDATION', 'Перевірте введені дані', { [field]: message });
const slotTaken = () => new AppError(409, 'SLOT_TAKEN', 'Цей час уже зайнято. Оберіть інший');

function sortIds(ids) {
  return [...new Set(ids.map(String))].sort(
    (a, b) => a.length - b.length || a.localeCompare(b, 'en'),
  );
}

function hasOverlap(visit, startAt, endAt) {
  return visit.startAt < endAt && visit.endAt > startAt;
}

function createAppointmentsService({
  repository,
  catalog,
  staff,
  shifts,
  notifications,
  materials,
  cancellations,
  config,
  now = Date.now,
}) {
  async function lockMasters(ids, transaction) {
    for (const id of sortIds(ids)) await staff.lockMaster(id, transaction);
  }

  function validateStart(startAt, date, role, timestamp) {
    const instant = startAt.getTime();
    if (!slotGrid(date, config.SLOT_STEP_MINUTES).includes(instant)) {
      throw validation('startAt', 'Оберіть час на сітці слотів');
    }
    const { earliest, latest } = bookingWindow(timestamp, role, config);
    if (instant < earliest || instant > latest) {
      throw validation('startAt', 'Початок запису поза дозволеним вікном бронювання');
    }
  }

  async function availability(ids, startAt, endAt, transaction, excludedId) {
    const date = dateInKyiv(startAt);
    const { start, end } = dayBounds(date);
    const workShifts = await shifts.forBookingDate(ids, date, transaction);
    const occupied = await repository.occupiedInRange(ids, start, end, transaction, excludedId);
    const byMaster = new Map();
    for (const visit of occupied) {
      const id = String(visit.masterId);
      if (!byMaster.has(id)) byMaster.set(id, []);
      byMaster.get(id).push(visit);
    }
    const available = [];
    for (const shift of workShifts) {
      const bounds = shiftBounds(date, shift.startTime, shift.endTime);
      if (startAt < bounds.start || endAt > bounds.end) continue;
      const visits = byMaster.get(String(shift.masterId)) ?? [];
      if (visits.some((visit) => hasOverlap(visit, startAt, endAt))) continue;
      available.push({
        id: shift.masterId,
        count: visits.filter((visit) => visit.startAt >= start && visit.startAt < end).length,
      });
    }
    return available.sort((a, b) => a.count - b.count);
  }

  async function createBooking(input, actor, transaction) {
    const clientId = actor.role === 'admin' ? input.clientId : actor.id;
    if (!clientId || (actor.role === 'client' && input.clientId !== undefined)) {
      throw validation('clientId', 'Вкажіть клієнта лише під час запису адміністратором');
    }
    if (!(await repository.activeClient(clientId, transaction))) {
      throw validation('clientId', 'Оберіть активного клієнта');
    }
    const startAt = new Date(input.startAt);
    const date = dateInKyiv(startAt);
    validateStart(startAt, date, actor.role, now());

    const candidates = await staff.findBookingMasters(
      input.serviceIds,
      input.masterId,
      transaction,
    );
    await lockMasters(
      candidates.map(({ id }) => id),
      transaction,
    );
    const timestamp = now();
    validateStart(startAt, date, actor.role, timestamp);

    const services = await catalog.findActiveServices(input.serviceIds, transaction, true);
    if (services.length !== input.serviceIds.length) {
      throw validation('serviceIds', 'Оберіть наявні активні послуги з активних категорій');
    }
    if (input.masterId && !candidates.length) {
      throw validation('masterId', 'Оберіть активного майстра, який виконує всі послуги');
    }
    const confirmed = await staff.findBookingMasters(input.serviceIds, input.masterId, transaction);
    const locked = new Set(candidates.map(({ id }) => String(id)));
    const ids = confirmed.map(({ id }) => id).filter((id) => locked.has(String(id)));
    if (!ids.length) throw slotTaken();

    const total = services.reduce((sum, service) => sum + centsOf(service.price), 0);
    if (total > 9_999_999_999)
      throw validation('serviceIds', 'Загальна вартість перевищує допустиму межу');
    const duration = services.reduce((sum, service) => sum + service.durationMin, 0);
    const endAt = new Date(startAt.getTime() + duration * minute);
    const [chosen] = await availability(ids, startAt, endAt, transaction);
    if (!chosen) throw slotTaken();

    const appointment = await repository.create(
      {
        startAt,
        endAt,
        masterId: chosen.id,
        clientId,
        price: decimal(total),
        ...reminderFlags(startAt, timestamp),
      },
      transaction,
    );
    const selected = new Map(services.map((service) => [service.id, service]));
    await repository.createItems(
      input.serviceIds.map((id, index) => ({
        appointmentId: appointment.id,
        serviceId: id,
        position: index + 1,
        price: selected.get(id).price,
        durationMin: selected.get(id).durationMin,
      })),
      transaction,
    );
    await repository.audit('appointment_create', appointment.id, actor.id, transaction);
    await notifications.confirmation(
      appointment,
      `Ваш запис на ${appointmentDateTime(startAt)} підтверджено.`,
      transaction,
    );
    return appointmentDto(await repository.view(appointment.id, transaction));
  }

  async function changeBooking(id, actor, requestedMaster, transaction, change) {
    const observed = await repository.find(id, transaction);
    checkOwner(observed, actor);
    const originalMaster = String(observed.masterId);
    const target = changeMaster(observed, requestedMaster, actor.role);
    await lockMasters([originalMaster, target], transaction);

    const current = await repository.find(id, transaction, true);
    checkOwner(current, actor);
    if (String(current.masterId) !== originalMaster) {
      throw new AppError(
        409,
        'INVALID_TRANSITION',
        'Запис уже змінено. Оновіть дані й повторіть дію',
      );
    }
    const timestamp = now();
    checkChangeAllowed(current, actor.role, timestamp, config);
    return change(current, target, timestamp);
  }

  async function write(work) {
    try {
      return await (notifications.transaction ?? shifts.transaction)(work);
    } catch (error) {
      if (
        error instanceof UniqueConstraintError &&
        Object.keys(error.fields ?? {}).some((key) =>
          key.endsWith('uq_appointments_master_active_start'),
        )
      ) {
        throw slotTaken();
      }
      throw error;
    }
  }

  return {
    create: (input, actor) => write((transaction) => createBooking(input, actor, transaction)),
    list({ page = 1, pageSize = config.PAGE_SIZE, from, to, ...filters }, actor) {
      return shifts.transaction(async (transaction) => {
        const offset = (page - 1) * pageSize;
        const admin = actor.role === 'admin';
        const { rows, count } = admin
          ? await repository.listAdmin(
              {
                ...filters,
                start: from ? dayBounds(from).start : undefined,
                end: to ? dayBounds(to).end : undefined,
              },
              offset,
              pageSize,
              transaction,
            )
          : await repository.listOwn(actor.id, offset, pageSize, transaction);
        const items = rows.map((visit) =>
          admin ? staffAppointmentDto(visit, actor.role) : appointmentDto(visit),
        );
        return { items, page, pageSize, total: count };
      }, true);
    },
    async detail(id, actor) {
      const visit = await repository.view(id);
      checkOwner(visit, actor);
      return actor.role === 'client'
        ? appointmentDto(visit)
        : staffAppointmentDto(visit, actor.role);
    },
    schedule(masterId, { from, to }, actor) {
      return shifts.transaction(async (tx) => {
        if (!(await shifts.findMaster(masterId, tx)))
          throw new AppError(404, 'NOT_FOUND', 'Ресурс не знайдено');
        const visits = await repository.schedule(
          masterId,
          dayBounds(from).start,
          dayBounds(to).end,
          tx,
        );
        return { from, to, items: visits.map((visit) => staffAppointmentDto(visit, actor.role)) };
      }, true);
    },
    status(id, status, actor) {
      return write(async (tx) => {
        const observed = await repository.find(id, tx);
        checkOwner(observed, actor);
        await lockMasters([observed.masterId], tx);
        const current = await repository.find(id, tx, true);
        checkOwner(current, actor);
        if (String(current.masterId) !== String(observed.masterId))
          throw new AppError(
            409,
            'INVALID_TRANSITION',
            'Запис уже змінено. Оновіть дані й повторіть дію',
          );
        const values = transitionVisit(current, status, new Date(now()));
        await repository.setStatus(id, values, tx);
        if (status === 'done') await materials?.writeOff(id, actor.id, tx);
        await repository.audit('appointment_status_change', id, actor.id, tx);
        return staffAppointmentDto(await repository.view(id, tx), actor.role);
      });
    },
    cancel(id, actor) {
      return write((tx) =>
        changeBooking(id, actor, undefined, tx, (appointment) =>
          cancellations.cancel([appointment], actor.id, tx, ''),
        ),
      );
    },
    reschedule(id, input, actor) {
      return write((tx) =>
        changeBooking(id, actor, input.masterId, tx, async (appointment, target, timestamp) => {
          const startAt = new Date(input.startAt);
          validateStart(startAt, dateInKyiv(startAt), actor.role, timestamp);
          if (
            startAt.getTime() === appointment.startAt.getTime() &&
            target === String(appointment.masterId)
          ) {
            return appointmentDto(await repository.view(id, tx));
          }

          const details = await rescheduleServices(repository, catalog, id, tx, true);
          if (!details) throw slotTaken();
          const [master] = await staff.findBookingMasters(details.serviceIds, target, tx);
          if (!master) throw slotTaken();
          const endAt = new Date(startAt.getTime() + details.durationMinutes * minute);
          if (!(await availability([master.id], startAt, endAt, tx, id)).length) throw slotTaken();

          await repository.move(
            id,
            { masterId: master.id, startAt, endAt, ...reminderFlags(startAt, timestamp) },
            tx,
          );
          await repository.audit('appointment_reschedule', appointment.id, actor.id, tx);
          await notifications.confirmation(
            appointment,
            `Ваш запис перенесено на ${appointmentDateTime(startAt)}.`,
            tx,
            'rescheduled',
          );
          return appointmentDto(await repository.view(id, tx));
        }),
      );
    },
  };
}

module.exports = { createAppointmentsService };
