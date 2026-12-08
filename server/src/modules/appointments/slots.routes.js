const { Router } = require('express');
const { createRequireAuth, requireRole } = require('../../middleware/auth');
const { validateQuery } = require('../../middleware/validate');
const { createSlotsController } = require('./slots.controller');
const { query } = require('./slots.schemas');

function createSlotsRouter({ authService, tokens, slotsService }) {
  const router = Router();
  router.get(
    '/slots',
    createRequireAuth({ authService, tokens })(),
    requireRole('client', 'admin'),
    validateQuery(query),
    createSlotsController(slotsService),
  );
  return router;
}

module.exports = { createSlotsRouter };
