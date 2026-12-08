const { Router, json } = require('express');
const { createRequireAuth, requireRole } = require('../../middleware/auth');
const { validateBody, validateQuery, validateParams } = require('../../middleware/validate');
const { createCatalogController } = require('./catalog.controller');
const schemas = require('./catalog.schemas');

function createCatalogRouter({ authService, tokens, catalogService }) {
  const router = Router();
  const controller = createCatalogController(catalogService);
  const adminOnly = [createRequireAuth({ authService, tokens })(), requireRole('admin')];
  const parseBody = json({ limit: '16kb' });

  function allowInactive(req, res, next) {
    if (!req.validatedQuery.includeInactive) return next('route');
    res.set('Cache-Control', 'no-store');
    next();
  }

  router.get(
    '/service-categories',
    validateQuery(schemas.categoriesQuery),
    allowInactive,
    adminOnly,
    controller.listCategories,
  );
  router.get('/service-categories', controller.listCategories);
  router.get(
    '/services',
    validateQuery(schemas.servicesQuery),
    allowInactive,
    adminOnly,
    controller.listServices,
  );
  router.get('/services', controller.listServices);
  router.post(
    '/service-categories',
    adminOnly,
    parseBody,
    validateBody(schemas.category),
    controller.createCategory,
  );
  router.patch(
    '/service-categories/:id',
    adminOnly,
    validateParams(schemas.idParams),
    parseBody,
    validateBody(schemas.categoryPatch),
    controller.updateCategory,
  );
  router.post(
    '/services',
    adminOnly,
    parseBody,
    validateBody(schemas.service),
    controller.createService,
  );
  router.patch(
    '/services/:id',
    adminOnly,
    validateParams(schemas.idParams),
    parseBody,
    validateBody(schemas.servicePatch),
    controller.updateService,
  );
  return router;
}

module.exports = { createCatalogRouter };
