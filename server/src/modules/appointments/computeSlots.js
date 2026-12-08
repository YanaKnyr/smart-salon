const { localDate } = require('../shifts/shiftDates');

const minuteMs = 60_000;

function slotGrid(date, stepMinutes) {
  const day = localDate(date);
  const grid = [];

  for (let minute = 0; minute < 24 * 60; minute += stepMinutes) {
    const hour = Math.floor(minute / 60);
    const minuteOfHour = minute % 60;
    const local = day.set({ hour, minute: minuteOfHour, second: 0, millisecond: 0 });
    if (local.hour !== hour || local.minute !== minuteOfHour || local.toISODate() !== date)
      continue;
    for (const instant of local.getPossibleOffsets()) grid.push(instant.toMillis());
  }

  return grid.sort((a, b) => a - b);
}

function computeSlots({ shift, occupied = [], grid, durationMinutes, earliest, latest }) {
  if (!shift) return [];

  const duration = durationMinutes * minuteMs;
  const slots = [];
  let cursor = shift.start;
  let index = 0;

  function addGap(end) {
    while (grid[index] < Math.max(cursor, earliest)) index += 1;
    while (grid[index] <= latest && grid[index] + duration <= end) {
      slots.push(grid[index]);
      index += 1;
    }
  }

  for (const busy of occupied) {
    if (busy.end <= cursor) continue;
    if (busy.start >= shift.end) break;
    addGap(busy.start);
    cursor = Math.max(cursor, busy.end);
    if (cursor >= shift.end) break;
  }
  if (cursor < shift.end) addGap(shift.end);
  return slots;
}

module.exports = { computeSlots, slotGrid };
