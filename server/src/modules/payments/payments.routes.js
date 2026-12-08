const { Router, json } = require('express');
const { z } = require('zod');
const { createRequireAuth, requireRole } = require('../../middleware/auth');
const { validateBody, validateParams } = require('../../middleware/validate');
const { createPaymentsController } = require('./payments.controller');
const { params } = require('../appointments/appointments.schemas');

function createPaymentsRouter({ authService, tokens, paymentsService }) {
  const router = Router();
  const admin = [
    createRequireAuth({ authService, tokens })(),
    requireRole('admin'),
    validateParams(params),
  ];
  const controller = createPaymentsController(paymentsService);
  router.get('/:id/payment/preview', admin, controller.preview);
  router.post(
    '/:id/payment',
    admin,
    json({ limit: '16kb' }),
    validateBody(z.strictObject({ method: z.enum(['cash', 'card']) })),
    controller.create,
  );
  return router;
}

module.exports = { createPaymentsRouter };
