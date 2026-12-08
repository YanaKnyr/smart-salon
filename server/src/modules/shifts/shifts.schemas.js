const { z } = require('zod');
const { localDate } = require('./shiftDates');

const identifiers = z
  .string()
  .regex(/^[1-9]\d{0,19}$/)
  .refine((id) => id.length < 20 || id <= '18446744073709551615');
const masterId = z
  .union([z.string(), z.number().safe().int().positive()])
  .transform(String)
  .pipe(identifiers);
const date = z
  .string()
  .regex(/^[1-9]\d{3}-\d{2}-\d{2}$/)
  .refine((value) => localDate(value).isValid, 'Вкажіть дійсну календарну дату');
const time = z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/);
const queryInt = (max) =>
  z.string().regex(/^\d+$/).transform(Number).pipe(z.number().int().min(1).max(max));
const range = { from: date, to: date };

const ordered = ({ from, to }) => from <= to;
const list = z
  .strictObject({
    ...range,
    page: queryInt(2147483647).optional(),
    pageSize: queryInt(100).optional(),
  })
  .refine(ordered, { path: ['to'], message: 'Кінець діапазону має бути не раніше початку' });

const create = z
  .strictObject({
    masterId,
    ...range,
    type: z.enum(['working', 'day_off', 'vacation', 'sick_leave']).default('working'),
    startTime: time.nullish(),
    endTime: time.nullish(),
    repeat: z.enum(['none', 'daily', 'weekly']),
    weekdays: z.array(z.number().int().min(1).max(7)).min(1).max(7).optional(),
    dryRun: z.boolean().default(false),
    conflictMode: z.enum(['skip', 'replace', 'replace_and_cancel']).optional(),
  })
  .superRefine((data, context) => {
    function issue(field, message) {
      context.addIssue({ code: 'custom', path: [field], message });
    }
    if (!ordered(data)) issue('to', 'Кінець діапазону має бути не раніше початку');
    else if (localDate(data.to).diff(localDate(data.from), 'days').days >= 366) {
      issue('to', 'Діапазон має містити не більше 366 календарних днів');
    }
    if (data.repeat === 'none' && data.from !== data.to)
      issue('to', 'Для разової зміни дати мають збігатися');
    if (data.repeat === 'weekly' && !data.weekdays) issue('weekdays', 'Оберіть дні тижня');
    if (data.repeat !== 'weekly' && data.weekdays)
      issue('weekdays', 'Дні тижня задають для щотижневого повторення');
    if (data.type === 'working') {
      if (!data.startTime) issue('startTime', 'Вкажіть початок зміни');
      if (!data.endTime || data.startTime >= data.endTime)
        issue('endTime', 'Вкажіть кінець зміни пізніше її початку');
    } else if (data.startTime != null || data.endTime != null) {
      issue('startTime', 'Для відсутності межі зміни не задають');
    }
  });

module.exports = {
  date,
  idParams: z.strictObject({ id: identifiers }),
  list,
  create,
  remove: z.strictObject({
    cancelAppointments: z
      .enum(['true', 'false'])
      .transform((flag) => flag === 'true')
      .optional(),
  }),
};
