const { z } = require('zod');

const id = z.number().int().min(1).max(4294967295);
const queryInteger = (schema) => z.string().regex(/^\d+$/).transform(Number).pipe(schema);
const decimal = /^(?:0|[1-9]\d{0,6})(?:\.\d{1,2})?$/;

function toCents(value, context) {
  const text = String(value);
  if (decimal.test(text)) {
    const [whole, fraction = ''] = text.split('.');
    const cents = Number(whole) * 100 + Number(fraction.padEnd(2, '0'));
    if (cents <= 100_000_000) return cents;
  }

  context.addIssue({
    code: 'custom',
    message: 'Вкажіть ціну від 0 до 1 000 000 з точністю до копійок',
  });
  return z.NEVER;
}

const category = z.strictObject({
  name: z.string().trim().min(1).max(100),
  isActive: z.boolean().optional(),
});
const service = z.strictObject({
  name: z.string().trim().min(1).max(150),
  description: z.string().trim().max(2000).nullable().optional(),
  categoryId: id,
  durationMin: z.number().int().min(15).max(600).multipleOf(15),
  price: z.number().transform(toCents),
  isActive: z.boolean().optional(),
});

const hasChanges = (value) => Object.keys(value).length > 0;
const emptyPatch = 'Вкажіть хоча б одне поле для оновлення';
const categoriesQuery = z.strictObject({
  page: queryInteger(z.number().int().min(1).max(2147483647)).optional(),
  pageSize: queryInteger(z.number().int().min(1).max(100)).optional(),
  includeInactive: z
    .enum(['true', 'false'])
    .transform((value) => value === 'true')
    .optional(),
});
const servicesQuery = categoriesQuery.extend({
  q: z.string().trim().min(1).max(150).optional(),
  categoryId: queryInteger(id).optional(),
  durationMax: queryInteger(z.number().int().min(1).max(65535)).optional(),
  priceMax: z.string().transform(toCents).optional(),
});

module.exports = {
  idParams: z.strictObject({ id: queryInteger(id) }),
  category,
  service,
  categoryPatch: category.partial().refine(hasChanges, emptyPatch),
  servicePatch: service.partial().refine(hasChanges, emptyPatch),
  categoriesQuery,
  servicesQuery,
};
