const { z } = require('zod');
const { register } = require('./modules/auth/auth.schemas');

const port = z.coerce.number().int().min(1).max(65535);
const positiveInt = z.coerce.number().int().positive();
const bool = z.stringbool({ truthy: ['true'], falsy: ['false'] });
const adminFields = {
  email: 'ADMIN_EMAIL',
  password: 'ADMIN_PASSWORD',
  phone: 'ADMIN_PHONE',
  firstName: 'ADMIN_FIRST_NAME',
  lastName: 'ADMIN_LAST_NAME',
};

const schema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    PORT: port.default(3000),
    DB_HOST: z.string().trim().min(1).default('localhost'),
    DB_PORT: port.default(3306),
    DB_NAME: z.string().trim().min(1),
    DB_USER: z.string().trim().min(1),
    DB_PASSWORD: z.string().min(1),
    DB_POOL_MAX: positiveInt.max(100).default(10),
    DB_POOL_ACQUIRE_TIMEOUT_MS: positiveInt.max(60_000).default(10_000),
    JWT_SECRET: z.string().min(32),
    COOKIE_SECURE: z.stringbool({ truthy: ['true'], falsy: ['false'] }).default(false),
    JWT_EXPIRES_HOURS: positiveInt.max(24).default(24),
    BCRYPT_ROUNDS: positiveInt.min(4).max(15).default(12),
    LOGIN_MAX_ATTEMPTS: positiveInt.max(255).default(5),
    LOGIN_LOCK_MINUTES: positiveInt.default(15),
    RATE_LIMIT_GENERAL_PER_MIN: positiveInt.default(300),
    PAGE_SIZE: positiveInt.max(100).default(20),
    SLOT_STEP_MINUTES: positiveInt.default(15),
    BOOKING_MIN_LEAD_MINUTES: z.coerce.number().int().nonnegative().default(60),
    BOOKING_MAX_DAYS: positiveInt.default(60),
    CANCEL_MIN_HOURS: positiveInt.default(2),
    UPLOAD_DIR: z.string().trim().min(1).default('uploads'),
    RUN_CRON: bool.default(false),
    SMTP_HOST: z.string().trim().default(''),
    SMTP_PORT: port.default(1025),
    SMTP_SECURE: bool.default(false),
    SMTP_USER: z.string().default(''),
    SMTP_PASSWORD: z.string().default(''),
    MAIL_FROM: z.string().trim().min(1).default('Smart Salon <noreply@smart-salon.test>'),
    SALON_NAME: z.string().trim().min(1).default('Smart Salon'),
    SALON_ADDRESS: z.string().trim().default(''),
    SALON_PHONE: z.string().trim().default(''),
    SALON_HOURS: z.string().trim().default(''),
    RATE_LIMIT_AUTH_PER_15MIN: positiveInt.default(50),
    ADMIN_EMAIL: z.string().optional(),
    ADMIN_PASSWORD: z.string().optional(),
    ADMIN_PHONE: z.string().optional(),
    ADMIN_FIRST_NAME: z.string().optional(),
    ADMIN_LAST_NAME: z.string().optional(),
  })
  .superRefine(({ SMTP_USER, SMTP_PASSWORD }, context) => {
    if (Boolean(SMTP_USER) !== Boolean(SMTP_PASSWORD)) {
      context.addIssue({
        code: 'custom',
        path: ['SMTP_USER'],
        message: 'Для SMTP вкажіть і користувача, і пароль',
      });
    }
  })
  .transform((values, context) => {
    const admin = Object.fromEntries(
      Object.entries(adminFields).map(([field, envName]) => [field, values[envName]]),
    );
    if (!Object.values(admin).some(Boolean)) return values;

    const result = register.safeParse(admin, { error: z.locales.ua().localeError });
    if (!result.success) {
      for (const { path, message } of result.error.issues) {
        context.addIssue({ code: 'custom', path: [adminFields[path[0]]], message });
      }
      return z.NEVER;
    }
    return { ...values, admin: result.data };
  });

class ConfigError extends Error {}

function loadConfig(env = process.env) {
  const result = schema.safeParse(env, { error: z.locales.ua().localeError });

  if (!result.success) {
    const issues = result.error.issues.map(({ path, message }) => `${path.join('.')}: ${message}`);
    throw new ConfigError(`Некоректна конфігурація: ${issues.join(', ')}`);
  }

  return result.data;
}

module.exports = { ConfigError, loadConfig };
