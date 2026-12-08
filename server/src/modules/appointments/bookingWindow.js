const { DateTime } = require('luxon');
const { zone } = require('../shifts/shiftDates');

function bookingWindow(now, role, config) {
  const local = DateTime.fromMillis(now, { zone });
  return {
    earliest: now + (role === 'admin' ? 0 : config.BOOKING_MIN_LEAD_MINUTES) * 60_000,
    latest: local.plus({ days: config.BOOKING_MAX_DAYS }).toMillis(),
  };
}

function canChangeAppointment(startAt, now, role, config) {
  return role === 'admin' || startAt.getTime() - now >= config.CANCEL_MIN_HOURS * 3_600_000;
}

function reminderFlags(startAt, now) {
  const lead = startAt.getTime() - now;
  return { reminder24Sent: lead < 24 * 3_600_000, reminder1Sent: lead < 3_600_000 };
}

module.exports = { bookingWindow, canChangeAppointment, reminderFlags };
