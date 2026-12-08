const { z } = require('zod');
const { date } = require('../shifts/shifts.schemas');

const idText = z
  .string()
  .regex(/^[1-9]\d{0,19}$/)
  .refine((id) => id.length < 20 || id <= '18446744073709551615');
const id = z.union([idText, z.number().int().positive()]).transform(String);
const startAt = z.iso
  .datetime()
  .refine((value) => !/\.\d{4,}Z$/.test(value), 'Вкажіть час у UTC з точністю до мілісекунд');

const create = z.strictObject({
  clientId: id.optional(),
  masterId: id.nullable(),
  serviceIds: z
    .array(z.number().int().min(1).max(4294967295))
    .min(1)
    .max(255)
    .refine((ids) => new Set(ids).size === ids.length, 'Перелік послуг містить повторювані ID'),
  startAt,
});

const pageNumber = (max) =>
  z.string().regex(/^\d+$/).transform(Number).pipe(z.number().int().min(1).max(max));

const pagination = {
  page: pageNumber(2147483647).optional(),
  pageSize: pageNumber(100).optional(),
};
const search = z.string().trim().min(1).max(255);
const ordered = ({ from, to }) => !from || !to || from <= to;
const orderError = { path: ['to'], message: 'Кінець діапазону має бути не раніше початку' };

module.exports = {
  create,
  params: z.strictObject({ id: idText }),
  pagination,
  search,
  list: z.strictObject(pagination),
  listAdmin: z
    .strictObject({
      ...pagination,
      q: search.optional(),
      status: z.enum(['planned', 'in_progress', 'done', 'no_show', 'cancelled']).optional(),
      masterId: idText.optional(),
      from: date.optional(),
      to: date.optional(),
      order: z.enum(['asc', 'desc']).default('desc'),
    })
    .refine(ordered, orderError),
  schedule: z.strictObject({ from: date, to: date }).refine(ordered, orderError),
  status: z.strictObject({ status: z.enum(['in_progress', 'done', 'no_show']) }),
  reschedule: z.strictObject({ startAt, masterId: id.optional() }),
};
