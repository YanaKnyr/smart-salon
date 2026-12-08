const { z } = require('zod');
const { userFields, password } = require('../auth/auth.schemas');

const masterId = z
  .string()
  .regex(/^[1-9]\d{0,19}$/)
  .refine(
    (value) => value.length < 20 || value <= '18446744073709551615',
    'Некоректний ідентифікатор майстра',
  );
const serviceId = z.number().int().min(1).max(4294967295);
const queryInteger = (schema) => z.string().regex(/^\d+$/).transform(Number).pipe(schema);
const uniqueIds = (ids) => [...new Set(ids)];
const serviceIds = z.array(serviceId).transform(uniqueIds);
const queryServiceIds = z
  .string()
  .regex(/^\d+(,\d+)*$/)
  .transform((value) => value.split(',').map(Number))
  .pipe(serviceIds);

module.exports = {
  idParams: z.strictObject({ id: masterId }),
  list: z.strictObject({
    page: queryInteger(z.number().int().min(1).max(2147483647)).optional(),
    pageSize: queryInteger(z.number().int().min(1).max(100)).optional(),
    includeInactive: z
      .enum(['true', 'false'])
      .transform((value) => value === 'true')
      .optional(),
    serviceIds: queryServiceIds.optional(),
  }),
  create: z.strictObject({ ...userFields, temporaryPassword: password, serviceIds }),
  patch: z
    .strictObject(userFields)
    .partial()
    .refine((values) => Object.keys(values).length > 0, 'Вкажіть хоча б одне поле для оновлення'),
  services: z.strictObject({ serviceIds }),
  resetPassword: z.strictObject({ temporaryPassword: password }),
};
