const { z } = require('zod');
const { AppError } = require('../utils/AppError');

function validate(schema, source, target) {
  return (req, _res, next) => {
    const result = schema.safeParse(req[source], { error: z.locales.ua().localeError });
    if (!result.success) {
      const fields = {};
      for (const { path, message } of result.error.issues) {
        fields[path[0] ?? source] ??= message;
      }
      throw new AppError(400, 'VALIDATION', 'Перевірте правильність введених даних', fields);
    }

    req[target] = result.data;
    next();
  };
}

module.exports = {
  validateBody: (schema) => validate(schema, 'body', 'body'),
  validateQuery: (schema) => validate(schema, 'query', 'validatedQuery'),
  validateParams: (schema) => validate(schema, 'params', 'validatedParams'),
};
