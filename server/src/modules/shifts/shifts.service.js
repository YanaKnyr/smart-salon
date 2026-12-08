const { AppError } = require('../../utils/AppError');
const { expandShifts, dayBounds, dateInKyiv } = require('./shiftDates');

const notFound = () => new AppError(404, 'NOT_FOUND', 'Ресурс не знайдено');

function shiftData({ workDate, startTime, endTime, type = 'working' }) {
  return {
    workDate,
    type,
    startTime: startTime?.slice(0, 5) ?? null,
    endTime: endTime?.slice(0, 5) ?? null,
  };
}

function shiftDto(shift) {
  return { id: shift.id, masterId: shift.masterId, ...shiftData(shift) };
}

function visitDto({ id, startAt, endAt }) {
  return { id, startAt, endAt };
}

function conflictsFor(shifts, existing, planned) {
  const byDate = new Map(existing.map((shift) => [shift.workDate, shift]));
  const visitsByDate = new Map();
  for (const visit of planned) {
    const date = dateInKyiv(visit.startAt);
    if (!visitsByDate.has(date)) visitsByDate.set(date, []);
    visitsByDate.get(date).push(visit);
  }

  return shifts.map((shift) => ({
    shift,
    existing: byDate.get(shift.workDate),
    uncovered: (visitsByDate.get(shift.workDate) ?? []).filter(
      (visit) => !shift.startAt || visit.startAt < shift.startAt || visit.endAt > shift.endAt,
    ),
  }));
}

function conflictDto({ shift, existing, uncovered }) {
  return {
    workDate: shift.workDate,
    existingShift: existing ? shiftDto(existing) : null,
    appointments: uncovered.map(visitDto),
  };
}

function createShiftsService({
  repository,
  staffRepository,
  cancellations,
  notifications,
  config,
}) {
  const transaction = notifications?.transaction ?? repository.transaction;
  async function list(id, { from, to, page = 1, pageSize = config.PAGE_SIZE }, actor) {
    if (actor.role === 'master' && String(actor.id) !== id) {
      throw new AppError(403, 'FORBIDDEN', 'Недостатньо прав для цієї дії');
    }
    if (!(await repository.findMaster(id))) throw notFound();
    const { rows, count } = await repository.list(id, from, to, (page - 1) * pageSize, pageSize);
    return { items: rows.map(shiftDto), page, pageSize, total: count };
  }

  function create(input, actorId) {
    const candidates = expandShifts(input);
    const { masterId, from, to, dryRun, conflictMode } = input;
    return transaction(async (tx) => {
      const master = dryRun
        ? await repository.findMaster(masterId, tx)
        : await staffRepository.lockMaster(masterId, tx);
      if (!master) throw notFound();
      if (!master.isActive) {
        throw new AppError(409, 'MASTER_INACTIVE', 'Майстра деактивовано');
      }
      const existing = await repository.shiftsInRange(masterId, from, to, tx);
      const planned = await cancellations.plannedInRange(
        masterId,
        dayBounds(from).start,
        dayBounds(to).end,
        tx,
      );
      const dates = conflictsFor(candidates, existing, planned);
      const conflicts = dates
        .filter((day) => day.existing || day.uncovered.length)
        .map(conflictDto);

      if (dryRun) return { shifts: candidates.map(shiftData), conflicts };
      if (conflicts.length && !conflictMode) {
        throw new AppError(409, 'SHIFT_CONFLICT', 'Виявлено конфлікти графіка', undefined, {
          conflicts,
        });
      }

      const result = { created: [], replaced: [], skipped: [], cancelledAppointmentIds: [] };
      for (const day of dates) {
        const { shift, existing: previous, uncovered } = day;
        if (
          (conflictMode === 'skip' && (previous || uncovered.length)) ||
          (conflictMode === 'replace' && uncovered.length)
        ) {
          result.skipped.push(conflictDto(day));
          continue;
        }

        if (uncovered.length) {
          result.cancelledAppointmentIds.push(
            ...(await cancellations.cancel(uncovered, actorId, tx)),
          );
        }
        const values = shiftData(shift);
        if (previous) {
          await repository.update(previous.id, values, tx);
          await repository.audit('shift_update', previous.id, actorId, tx);
          result.replaced.push({ id: previous.id, masterId: previous.masterId, ...values });
        } else {
          const created = await repository.create({ masterId, ...values }, tx);
          await repository.audit('shift_create', created.id, actorId, tx);
          result.created.push(shiftDto(created));
        }
      }
      return result;
    }, dryRun);
  }

  function remove(id, cancelAppointments, actorId) {
    return transaction(async (tx) => {
      const found = await repository.findShift(id, tx);
      if (!found || !(await staffRepository.lockMaster(found.masterId, tx))) throw notFound();
      const shift = await repository.findShift(id, tx);
      if (!shift) throw notFound();

      const { start, end } = dayBounds(shift.workDate);
      const planned = await cancellations.plannedInRange(shift.masterId, start, end, tx);
      if (planned.length && !cancelAppointments) {
        throw new AppError(
          409,
          'SHIFT_HAS_APPOINTMENTS',
          'Підтвердьте скасування записів перед видаленням зміни',
          undefined,
          { shift: shiftDto(shift), appointments: planned.map(visitDto) },
        );
      }
      await cancellations.cancel(planned, actorId, tx);
      await repository.remove(id, tx);
      await repository.audit('shift_delete', id, actorId, tx);
    });
  }

  return { list, create, remove };
}

module.exports = { createShiftsService, conflictsFor };
