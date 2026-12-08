const { Router, json } = require('express');
const { createRequireAuth, requireRole } = require('../../middleware/auth');
const { validateBody, validateParams, validateQuery } = require('../../middleware/validate');
const { createAppointmentsController } = require('./appointments.controller');
const schemas = require('./appointments.schemas');

function createAppointmentsRouter({ authService, tokens, appointmentsService }) {
  const router = Router();
  const authenticate = createRequireAuth({ authService, tokens })();
  const clientOrAdmin = [authenticate, requireRole('client', 'admin')];
  const body = json({ limit: '16kb' });
  const controller = createAppointmentsController(appointmentsService);
  const params = validateParams(schemas.params);
  const clientList = validateQuery(schemas.list);
  const adminList = validateQuery(schemas.listAdmin);
  const schedule = validateQuery(schemas.schedule);

  router.post(
    '/appointments',
    clientOrAdmin,
    body,
    validateBody(schemas.create),
    controller.create,
  );
  router.get(
    '/appointments',
    clientOrAdmin,
    (req, res, next) => (req.auth.role === 'admin' ? adminList : clientList)(req, res, next),
    controller.list,
  );
  router.get('/appointments/:id', authenticate, params, controller.detail);
  router.get(
    '/masters/me/schedule',
    authenticate,
    requireRole('master'),
    schedule,
    controller.schedule,
  );
  router.get(
    '/masters/:id/schedule',
    authenticate,
    requireRole('admin'),
    params,
    schedule,
    controller.schedule,
  );
  router.post(
    '/appointments/:id/status',
    authenticate,
    requireRole('master', 'admin'),
    params,
    body,
    validateBody(schemas.status),
    controller.status,
  );
  router.post('/appointments/:id/cancel', clientOrAdmin, params, controller.cancel);
  router.post(
    '/appointments/:id/reschedule',
    clientOrAdmin,
    params,
    body,
    validateBody(schemas.reschedule),
    controller.reschedule,
  );
  return router;
}

module.exports = { createAppointmentsRouter };
