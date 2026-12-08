const { Router, json } = require('express');
const { createRequireAuth, requireRole } = require('../../middleware/auth');
const { validateBody, validateParams, validateQuery } = require('../../middleware/validate');
const { createClientsController } = require('./clients.controller');
const { params, list: history } = require('../appointments/appointments.schemas');
const schemas = require('./clients.schemas');

function createClientsRouter({ authService, tokens, clientsService }) {
  const router = Router();
  const authenticate = createRequireAuth({ authService, tokens })();
  const admin = requireRole('admin');
  const controller = createClientsController(clientsService);
  const id = validateParams(params);
  const body = json({ limit: '16kb' });
  router.use(authenticate, (_req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  });
  router.get('/me/history', requireRole('client'), validateQuery(history), controller.history);
  router.use(admin);
  router.get('/', validateQuery(schemas.list), controller.list);
  router.post('/', body, validateBody(schemas.create), controller.create);
  router.get('/:id', id, controller.detail);
  router.get('/:id/history', id, validateQuery(history), controller.history);
  router.patch('/:id', id, body, validateBody(schemas.update), controller.update);
  router.patch('/:id/discount', id, body, validateBody(schemas.discount), controller.discount);
  return router;
}

module.exports = { createClientsRouter };
