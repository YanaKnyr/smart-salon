const { DateTime } = require('luxon');
const { AppError } = require('../../utils/AppError');

const zone = 'Europe/Kyiv';
const localDate = (date) => DateTime.fromISO(date, { zone });

function dayBounds(date) {
  const day = localDate(date).startOf('day');
  return { start: day.toUTC().toJSDate(), end: day.plus({ days: 1 }).toUTC().toJSDate() };
}

function localBoundary(date, time, field) {
  const value = DateTime.fromISO(`${date}T${time}`, { zone });
  const format = time.length === 8 ? 'yyyy-MM-dd HH:mm:ss' : 'yyyy-MM-dd HH:mm';
  if (
    !value.isValid ||
    value.toFormat(format) !== `${date} ${time}` ||
    value.getPossibleOffsets().length !== 1
  ) {
    throw new AppError(400, 'VALIDATION', 'Перевірте межі зміни', {
      [field]: `Час ${time} на дату ${date} не існує або має два значення за київським часом`,
    });
  }
  return value.toUTC().toJSDate();
}

function shiftBounds(date, startTime, endTime) {
  return {
    start: localBoundary(date, startTime, 'startTime'),
    end: localBoundary(date, endTime, 'endTime'),
  };
}

function expandShifts({ from, to, repeat, weekdays, startTime, endTime, type = 'working' }) {
  const last = localDate(to);
  const selected = new Set(weekdays);
  const shifts = [];

  for (let day = localDate(from); day <= last; day = day.plus({ days: 1 })) {
    if (repeat === 'weekly' && !selected.has(day.weekday)) continue;
    const workDate = day.toISODate();
    if (type !== 'working') {
      shifts.push({ workDate, type, startTime: null, endTime: null });
      continue;
    }
    const bounds = shiftBounds(workDate, startTime, endTime);
    shifts.push({
      workDate,
      startTime,
      endTime,
      startAt: bounds.start,
      endAt: bounds.end,
    });
  }
  return shifts;
}

function dateInKyiv(utc) {
  return DateTime.fromJSDate(utc, { zone }).toISODate();
}

module.exports = { zone, localDate, dayBounds, shiftBounds, expandShifts, dateInKyiv };
