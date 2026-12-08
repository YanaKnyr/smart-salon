const { AppError } = require('../utils/AppError');

function notFound(_req, _res, next) {
  next(new AppError(404, 'NOT_FOUND', 'Ресурс не знайдено'));
}

function errorHandler(error, _req, res, next) {
  if (res.headersSent) {
    return next(error);
  }

  if (error.type === 'entity.parse.failed') {
    return res.status(400).json({
      error: { code: 'BAD_JSON', message: 'Некоректний формат даних запиту' },
    });
  }
  if (error.type === 'entity.too.large') {
    return res.status(400).json({
      error: { code: 'VALIDATION', message: 'Завеликий розмір тіла запиту' },
    });
  }
  if (error instanceof AppError) {
    const { status, code, message, fields, details } = error;
    return res.status(status).json({ error: { code, message, fields, details } });
  }

  return res.status(500).json({
    error: { code: 'INTERNAL', message: 'Внутрішня помилка сервера' },
  });
}

module.exports = { notFound, errorHandler };
