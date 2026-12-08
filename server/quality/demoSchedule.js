const { DateTime } = require('luxon');
const { shiftBounds, zone } = require('../src/modules/shifts/shiftDates');

const historyDays = 28;
const upcomingDays = 21;

function workType(day, master) {
  if (master === 2 && day.day === 15) return 'vacation';
  if (master === 3 && day.day === 23) return 'sick_leave';
  return day.weekday === [7, 1, 3, 4, 2, 1, 7, 3][master] ? 'day_off' : 'working';
}

function visitPlans(day, master, shift, now, clientCount, minLead) {
  const date = day.toISODate();
  const start = DateTime.fromJSDate(shiftBounds(date, shift.startTime, shift.endTime).start, {
    zone,
  });
  const dayNumber = Number(date.replaceAll('-', ''));
  const plans = [];
  for (const [index, minutes] of [60, 210, 345].entries()) {
    const startAt = start.plus({ minutes });
    const sequence = dayNumber + master * 3 + index * 4;
    const historyStatus =
      sequence % 17 === 0 ? 'cancelled' : sequence % 17 === 1 ? 'no_show' : 'done';
    const past = startAt.plus({ minutes: master === 2 && sequence % 5 === 0 ? 110 : 95 }) <= now;
    const upcoming =
      startAt >= now.plus({ minutes: minLead }) && day <= now.startOf('day').plus({ days: 6 });
    if (!past && (!upcoming || sequence % 3 !== 0)) continue;
    const service = sequence % 3;
    plans.push({
      key: date + '.' + master + '.' + index,
      startAt: startAt.toJSDate(),
      status: past ? historyStatus : 'planned',
      client: (dayNumber * 5 + master * 3 + index) % clientCount,
      services: master === 2 && sequence % 5 === 0 ? [service, (service + 1) % 3] : [service],
      method:
        past && historyStatus === 'done' && sequence % 11 !== 0
          ? sequence % 2 === 0
            ? 'card'
            : 'cash'
          : null,
    });
  }
  return plans;
}

function readyStart(today, shift, now) {
  const { start, end } = shiftBounds(today.toISODate(), shift.startTime, shift.endTime);
  const lastStart = Math.min(now.toMillis(), end.getTime() - 90 * 60_000);
  const time = Math.floor(lastStart / 900_000) * 900_000;
  return time >= start.getTime() ? new Date(time) : null;
}

module.exports = { historyDays, upcomingDays, workType, visitPlans, readyStart };
