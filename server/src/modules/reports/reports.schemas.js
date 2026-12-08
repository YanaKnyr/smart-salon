const { z } = require('zod');
const { date } = require('../shifts/shifts.schemas');
const { localDate } = require('../shifts/shiftDates');
const { maxReportDays } = require('./reportPeriod');

function checkPeriod({ from, to }, context) {
  if (!from && !to) return;
  const issue = (field, message) => context.addIssue({ code: 'custom', path: [field], message });
  if (!from || !to) issue(from ? 'to' : 'from', 'Вкажіть обидві межі періоду');
  else if (from > to) issue('to', 'Кінець періоду має бути не раніше початку');
  else if (localDate(to).diff(localDate(from), 'days').days >= maxReportDays)
    issue('to', 'Період має містити не більше 366 календарних днів');
}

module.exports = {
  reportTypes: ['financial', 'masters', 'services', 'attendance'],
  reportQuery: z
    .strictObject({ from: date, to: date, format: z.enum(['json', 'csv']).optional() })
    .superRefine(checkPeriod),
  summaryQuery: z
    .strictObject({ from: date.optional(), to: date.optional() })
    .superRefine(checkPeriod),
};
