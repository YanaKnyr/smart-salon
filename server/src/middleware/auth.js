const { AppError } = require('../utils/AppError');

const unauthorized = () => new AppError(401, 'UNAUTHORIZED', 'Потрібна авторизація');

function createRequireAuth({ authService, tokens }) {
  return ({ allowPasswordChange = false } = {}) =>
    async (req, _res, next) => {
      let id;
      try {
        id = tokens.verify(req.cookies?.token);
      } catch {
        throw unauthorized();
      }

      const user = await authService.findCurrentUser(id);
      if (!user) throw unauthorized();
      if (!user.isActive) {
        throw new AppError(403, 'ACCOUNT_DISABLED', 'Обліковий запис деактивовано');
      }
      if (user.profile.mustChangePassword && !allowPasswordChange) {
        throw new AppError(403, 'PASSWORD_CHANGE_REQUIRED', 'Потрібно змінити тимчасовий пароль');
      }

      req.auth = user.profile;
      next();
    };
}

function requireRole(...roles) {
  return (req, _res, next) => {
    if (!req.auth) throw unauthorized();
    if (!roles.includes(req.auth.role)) {
      throw new AppError(403, 'FORBIDDEN', 'Недостатньо прав для цієї дії');
    }
    next();
  };
}

module.exports = { createRequireAuth, requireRole };
