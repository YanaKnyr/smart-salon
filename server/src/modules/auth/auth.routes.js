const { Router } = require('express');
const { createRequireAuth, requireRole } = require('../../middleware/auth');
const { validateBody } = require('../../middleware/validate');
const { createAuthController } = require('./auth.controller');
const schemas = require('./auth.schemas');

function createAuthRouter({ authService, tokens, authLimiter }) {
  const router = Router();
  const controller = createAuthController({ authService, tokens });
  const requireAuth = createRequireAuth({ authService, tokens });
  const allowPasswordChange = requireAuth({ allowPasswordChange: true });

  router.use((_req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  });
  router.post('/register', authLimiter, validateBody(schemas.register), controller.register);
  router.post('/login', authLimiter, validateBody(schemas.login), controller.login);
  router.get('/me', allowPasswordChange, controller.me);
  router.patch(
    '/me',
    requireAuth(),
    requireRole('client'),
    validateBody(schemas.updateProfile),
    controller.updateProfile,
  );
  router.post('/logout', allowPasswordChange, controller.logout);
  router.post(
    '/change-password',
    allowPasswordChange,
    validateBody(schemas.changePassword),
    controller.changePassword,
  );
  return router;
}

module.exports = { createAuthRouter };
