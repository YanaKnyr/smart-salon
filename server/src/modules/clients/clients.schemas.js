const { z } = require('zod');
const { userFields } = require('../auth/auth.schemas');
const { pagination, search } = require('../appointments/appointments.schemas');

const fields = { ...userFields, email: userFields.email.nullable().optional() };
const discount = z
  .union([z.string(), z.number()])
  .transform(String)
  .pipe(
    z
      .string()
      .regex(
        /^(?:0|[1-9]\d?)(?:\.\d{1,2})?$|^100(?:\.0{1,2})?$/,
        'Вкажіть знижку від 0 до 100% із точністю до сотих',
      ),
  );

module.exports = {
  list: z.strictObject({ ...pagination, q: search.optional() }),
  create: z.strictObject(fields),
  update: z
    .strictObject(fields)
    .partial()
    .refine((value) => Object.keys(value).length > 0),
  discount: z.strictObject({ discountPercent: discount }),
};
