const { Router, json } = require('express');
const { createRequireAuth, requireRole } = require('../../middleware/auth');
const { validateBody, validateParams, validateQuery } = require('../../middleware/validate');
const { createStaffController } = require('./staff.controller');
const schemas = require('./staff.schemas');

function createStaffRouter({ authService, tokens, staffService }) {
  const router = Router();
  const controller = createStaffController(staffService);
  const adminOnly = [createRequireAuth({ authService, tokens })(), requireRole('admin')];
  const id = validateParams(schemas.idParams);
  const parse = json({ limit: '16kb' });

  function allowInactive(req, res, next) {
    if (!req.validatedQuery.includeInactive) return next('route');
    res.set('Cache-Control', 'no-store');
    next();
  }

  router.get('/', validateQuery(schemas.list), allowInactive, adminOnly, controller.list);
  router.get('/', controller.list);
  router.get('/:id', id, controller.view);
  router.post('/', adminOnly, parse, validateBody(schemas.create), controller.create);
  router.patch('/:id', adminOnly, id, parse, validateBody(schemas.patch), controller.update);
  router.put(
    '/:id/services',
    adminOnly,
    id,
    parse,
    validateBody(schemas.services),
    controller.setServices,
  );
  router.post('/:id/deactivate', adminOnly, id, controller.deactivate);
  router.post(
    '/:id/reset-password',
    adminOnly,
    id,
    parse,
    validateBody(schemas.resetPassword),
    controller.resetPassword,
  );
  return router;
}

module.exports = { createStaffRouter };
