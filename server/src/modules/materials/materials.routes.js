const { Router, json } = require('express');
const { createRequireAuth, requireRole } = require('../../middleware/auth');
const { validateBody, validateParams, validateQuery } = require('../../middleware/validate');
const { createMaterialsController } = require('./materials.controller');
const schemas = require('./materials.schemas');

function createMaterialsRouter({ authService, tokens, materialsService }) {
  const router = Router();
  const admin = [createRequireAuth({ authService, tokens })(), requireRole('admin')];
  const controller = createMaterialsController(materialsService);
  const id = validateParams(schemas.idParams);
  const parse = json({ limit: '32kb' });
  const noStore = (_req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  };
  router.get('/materials', admin, noStore, validateQuery(schemas.list), controller.list);
  router.post('/materials', admin, parse, validateBody(schemas.create), controller.create);
  router.patch('/materials/:id', admin, id, parse, validateBody(schemas.update), controller.update);
  router.get(
    '/materials/:id/movements',
    admin,
    noStore,
    id,
    validateQuery(schemas.history),
    controller.history,
  );
  router.post(
    '/materials/:id/movements',
    admin,
    id,
    parse,
    validateBody(schemas.movement),
    controller.move,
  );
  router.get('/services/:id/materials', admin, noStore, id, controller.norms);
  router.put(
    '/services/:id/materials',
    admin,
    id,
    parse,
    validateBody(schemas.norms),
    controller.replaceNorms,
  );
  return router;
}

module.exports = { createMaterialsRouter };
