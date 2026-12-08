const { rateLimit } = require('express-rate-limit');
const { AppError } = require('../utils/AppError');

function createRateLimiters(config) {
  function limiter(windowMs, limit) {
    return rateLimit({
      windowMs,
      limit,
      standardHeaders: 'draft-8',
      legacyHeaders: false,
      handler(_req, _res, next) {
        next(new AppError(429, 'TOO_MANY_REQUESTS', 'Забагато запитів. Спробуйте пізніше'));
      },
    });
  }

  return {
    general: limiter(60_000, config.RATE_LIMIT_GENERAL_PER_MIN),
    auth: limiter(15 * 60_000, config.RATE_LIMIT_AUTH_PER_15MIN),
  };
}

module.exports = { createRateLimiters };
