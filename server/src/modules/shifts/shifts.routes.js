const { Router, json } = require('express');
const { createRequireAuth, requireRole } = require('../../middleware/auth');
const { validateBody, validateParams, validateQuery } = require('../../middleware/validate');
const { createShiftsController } = require('./shifts.controller');
const schemas = require('./shifts.schemas');

function createShiftsRouter({ authService, tokens, shiftsService }) {
  const router = Router();
  const controller = createShiftsController(shiftsService);
  const authenticate = createRequireAuth({ authService, tokens })();
  const admin = [authenticate, requireRole('admin')];
  const id = validateParams(schemas.idParams);

  router.get(
    '/masters/:id/shifts',
    authenticate,
    requireRole('admin', 'master'),
    id,
    validateQuery(schemas.list),
    controller.list,
  );
  router.post(
    '/shifts',
    admin,
    json({ limit: '16kb' }),
    validateBody(schemas.create),
    controller.create,
  );
  router.delete('/shifts/:id', admin, id, validateQuery(schemas.remove), controller.remove);
  return router;
}

module.exports = { createShiftsRouter };
