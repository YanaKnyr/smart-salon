const { AppError } = require('../utils/AppError');

const safeMethods = new Set(['GET', 'HEAD', 'OPTIONS']);

function requireSameOrigin(req, _res, next) {
  if (safeMethods.has(req.method)) return next();
  const origin = req.get('Origin');
  const site = req.get('Sec-Fetch-Site');
  let expected;
  if (origin) {
    try {
      expected = new URL(req.protocol + '://' + req.get('Host')).origin;
    } catch {
    }
  }
  if ((origin && origin !== expected) || (site && site !== 'same-origin' && site !== 'none')) {
    throw new AppError(403, 'ORIGIN_FORBIDDEN', 'Запит з іншого сайту заборонений');
  }
  next();
}

module.exports = { requireSameOrigin };
