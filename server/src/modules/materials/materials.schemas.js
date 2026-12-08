const { z } = require('zod');
const { pagination, search } = require('../appointments/appointments.schemas');
const { idParams } = require('../catalog/catalog.schemas');
const { quantityUnits, quantityDecimal } = require('./quantity');

const quantity = (signed = false) =>
  z.union([z.number(), z.string().trim()]).transform((value, context) => {
    const units = quantityUnits(value);
    if (units === null || units === 0n || (!signed && units < 0n)) {
      context.addIssue({
        code: 'custom',
        message: 'Вкажіть допустиму ненульову кількість із точністю до тисячних',
      });
      return z.NEVER;
    }
    return quantityDecimal(units);
  });
const fields = {
  name: z.string().trim().min(1).max(150),
  unit: z.string().trim().min(1).max(20),
  isActive: z.boolean().optional(),
};
const norm = z.strictObject({
  materialId: z.number().int().min(1).max(4294967295),
  quantityPerService: quantity(),
});

module.exports = {
  idParams,
  list: z.strictObject({ ...pagination, q: search.optional() }),
  history: z.strictObject(pagination),
  create: z.strictObject(fields),
  update: z
    .strictObject(fields)
    .partial()
    .refine((fields) => Object.keys(fields).length > 0),
  movement: z.discriminatedUnion('type', [
    z.strictObject({ type: z.literal('receipt'), quantity: quantity() }),
    z.strictObject({ type: z.literal('adjustment'), quantity: quantity(true) }),
  ]),
  norms: z.strictObject({
    materials: z
      .array(norm)
      .max(255)
      .refine(
        (entries) => new Set(entries.map(({ materialId }) => materialId)).size === entries.length,
        'Кожен матеріал можна вказати лише один раз',
      ),
  }),
};
