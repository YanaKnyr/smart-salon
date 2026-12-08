const { DateTime } = require('luxon');
const { localDate, zone } = require('../shifts/shiftDates');

const maxReportDays = 366;

function periodBounds({ from, to }) {
  const first = localDate(from).startOf('day');
  const last = localDate(to).plus({ days: 1 }).startOf('day');
  return {
    from,
    to,
    start: first.toUTC().toFormat('yyyy-MM-dd HH:mm:ss'),
    end: last.toUTC().toFormat('yyyy-MM-dd HH:mm:ss'),
  };
}

function dashboardDates(now) {
  const today = DateTime.fromMillis(now, { zone });
  const month = {
    from: today.startOf('month').toISODate(),
    to: today.endOf('month').toISODate(),
  };
  return { date: today.toISODate(), month };
}

module.exports = { maxReportDays, periodBounds, dashboardDates };
