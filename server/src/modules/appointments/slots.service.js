const { AppError } = require('../../utils/AppError');
const { dayBounds, shiftBounds } = require('../shifts/shiftDates');
const { bookingWindow } = require('./bookingWindow');
const { computeSlots, slotGrid } = require('./computeSlots');
const {
  checkOwner,
  changeMaster,
  checkChangeAllowed,
  rescheduleServices,
} = require('./rescheduleRules');

function createSlotsService({ catalog, staff, shifts, appointments, config, now = Date.now }) {
  return {
    async list({ serviceIds, date, masterId, appointmentId }, actor) {
      const timestamp = now();
      const window = bookingWindow(timestamp, actor.role, config);
      const { start, end } = dayBounds(date);

      return shifts.transaction(async (transaction) => {
        let selectedMaster = masterId;
        let selectedServices = serviceIds;
        let durationMinutes;
        if (appointmentId) {
          const appointment = await appointments.find(appointmentId, transaction);
          checkOwner(appointment, actor);
          checkChangeAllowed(appointment, actor.role, timestamp, config);
          selectedMaster = changeMaster(appointment, masterId, actor.role);
          const details = await rescheduleServices(
            appointments,
            catalog,
            appointmentId,
            transaction,
          );
          if (!details) return [];
          if (
            serviceIds &&
            (serviceIds.length !== details.serviceIds.length ||
              serviceIds.some((id) => !details.serviceIds.includes(id)))
          ) {
            throw new AppError(400, 'VALIDATION', 'Перевірте вибрані послуги', {
              serviceIds: 'Для перенесення використовуються ті самі послуги',
            });
          }
          selectedServices = details.serviceIds;
          durationMinutes = details.durationMinutes;
        } else {
          const services = await catalog.findActiveServices(serviceIds, transaction);
          if (services.length !== serviceIds.length) {
            throw new AppError(400, 'VALIDATION', 'Перевірте вибрані послуги', {
              serviceIds: 'Оберіть наявні активні послуги з активних категорій',
            });
          }
          durationMinutes = services.reduce((sum, service) => sum + service.durationMin, 0);
        }
        if (window.earliest >= end.getTime() || window.latest < start.getTime()) return [];

        const masters = await staff.findBookingMasters(
          selectedServices,
          selectedMaster,
          transaction,
        );
        if (!masters.length) return [];
        const workShifts = await shifts.forBookingDate(
          masters.map(({ id }) => id),
          date,
          transaction,
        );
        if (!workShifts.length) return [];
        const occupied = await appointments.occupiedInRange(
          workShifts.map((shift) => shift.masterId),
          start,
          end,
          transaction,
          appointmentId,
        );
        const byMaster = new Map();
        for (const visit of occupied) {
          const key = String(visit.masterId);
          if (!byMaster.has(key)) byMaster.set(key, []);
          byMaster.get(key).push({ start: visit.startAt.getTime(), end: visit.endAt.getTime() });
        }

        const grid = slotGrid(date, config.SLOT_STEP_MINUTES);
        const byStart = new Map();

        for (const shift of workShifts) {
          const bounds = shiftBounds(shift.workDate, shift.startTime, shift.endTime);
          for (const startAt of computeSlots({
            shift: { start: bounds.start.getTime(), end: bounds.end.getTime() },
            occupied: byMaster.get(String(shift.masterId)),
            grid,
            durationMinutes,
            ...window,
          })) {
            if (!byStart.has(startAt)) byStart.set(startAt, []);
            byStart.get(startAt).push(shift.masterId);
          }
        }

        return [...byStart]
          .sort(([a], [b]) => a - b)
          .map(([startAt, masterIds]) => ({
            startAt: new Date(startAt).toISOString(),
            masterIds,
          }));
      }, true);
    },
  };
}

module.exports = { createSlotsService };
