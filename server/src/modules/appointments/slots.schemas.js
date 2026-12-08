const { z } = require('zod');

const id = z
  .string()
  .regex(/^[1-9]\d{0,19}$/)
  .refine((value) => value.length < 20 || value <= '18446744073709551615');

const query = z
  .strictObject({
    serviceIds: z
      .string()
      .regex(/^[1-9]\d*(,[1-9]\d*)*$/)
      .transform((value) => value.split(',').map(Number))
      .pipe(z.array(z.number().int().min(1).max(4294967295)))
      .refine((ids) => new Set(ids).size === ids.length, 'Перелік послуг містить повторювані ID')
      .optional(),
    date: z.iso.date().refine((value) => value >= '1000-01-01', 'Некоректна дата'),
    masterId: id.optional(),
    appointmentId: id.optional(),
  })
  .refine(({ serviceIds, appointmentId }) => serviceIds || appointmentId, {
    path: ['serviceIds'],
    message: 'Вкажіть послуги або запис для перенесення',
  });

module.exports = { query };
