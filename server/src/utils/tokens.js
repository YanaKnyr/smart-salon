const jwt = require('jsonwebtoken');

const algorithm = 'HS256';

function createTokens(config) {
  const lifetime = config.JWT_EXPIRES_HOURS * 60 * 60;
  const cookie = { httpOnly: true, sameSite: 'strict', secure: config.COOKIE_SECURE, path: '/' };

  return {
    cookie,
    maxAge: lifetime * 1000,
    sign(user) {
      return jwt.sign({ role: user.role }, config.JWT_SECRET, {
        algorithm,
        subject: String(user.id),
        expiresIn: lifetime,
      });
    },
    verify(token) {
      const payload = jwt.verify(token, config.JWT_SECRET, { algorithms: [algorithm] });
      if (typeof payload.sub !== 'string' || !/^[1-9]\d{0,19}$/.test(payload.sub)) {
        throw new Error('Некоректний ідентифікатор користувача');
      }
      return payload.sub;
    },
  };
}

module.exports = { createTokens };
