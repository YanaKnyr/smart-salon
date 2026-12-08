const { Router } = require('express');
const { z } = require('zod');
const { createRequireAuth } = require('../../middleware/auth');
const { validateParams, validateQuery } = require('../../middleware/validate');
const { params, pagination } = require('../appointments/appointments.schemas');
const { createNotificationsController } = require('./notifications.controller');

function createNotificationsRouter({ authService, tokens, notificationsService }) {
  const router = Router();
  const authenticate = createRequireAuth({ authService, tokens })();
  const controller = createNotificationsController(notificationsService);
  const filters = z.strictObject({
    ...pagination,
    type: z.enum(['confirmation', 'reminder', 'cancellation']).optional(),
  });
  router.get('/', authenticate, validateQuery(filters), controller.list);
  router.post('/read-all', authenticate, controller.readAll);
  router.post('/:id/read', authenticate, validateParams(params), controller.read);
  return router;
}

module.exports = { createNotificationsRouter };
