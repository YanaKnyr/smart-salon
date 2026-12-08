const { z } = require('zod');
const { normalizePhone } = require('../../utils/phone');

const name = z.string().trim().min(1).max(100);
const email = z.string().trim().toLowerCase().max(255).pipe(z.email());
const phone = z.string().transform((value, context) => {
  const normalized = normalizePhone(value);
  if (normalized) return normalized;

  context.addIssue({ code: 'custom', message: 'Вкажіть телефон у форматі +380XXXXXXXXX' });
  return z.NEVER;
});
const currentPassword = z
  .string()
  .min(1)
  .refine(
    (value) => Buffer.byteLength(value, 'utf8') <= 72,
    'Пароль має містити не більше 72 байтів',
  );
const password = currentPassword.refine(
  (value) => [...value].length >= 8 && /\p{L}/u.test(value) && /[0-9]/.test(value),
  'Пароль має містити щонайменше 8 символів, літеру й цифру',
);

const userFields = { firstName: name, lastName: name, phone, email };
const register = z.strictObject({ ...userFields, password });
const login = z.strictObject({ email, password: currentPassword });
const changePassword = z.strictObject({ currentPassword, newPassword: password });
const updateProfile = z
  .strictObject(userFields)
  .partial()
  .refine((fields) => Object.keys(fields).length > 0, 'Вкажіть контактні дані для оновлення');

module.exports = {
  register,
  login,
  changePassword,
  updateProfile,
  userFields,
  password,
};
