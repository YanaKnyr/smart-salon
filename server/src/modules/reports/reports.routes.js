const { Router } = require('express');
const { createRequireAuth, requireRole } = require('../../middleware/auth');
const { validateQuery } = require('../../middleware/validate');
const { createReportsController } = require('./reports.controller');
const { reportTypes, reportQuery, summaryQuery } = require('./reports.schemas');

function createReportsRouter({ authService, tokens, reportsService }) {
  const router = Router();
  const admin = [createRequireAuth({ authService, tokens })(), requireRole('admin')];
  const controller = createReportsController(reportsService);
  for (const type of reportTypes)
    router.get('/reports/' + type, admin, validateQuery(reportQuery), controller.report(type));
  router.get('/admin/summary', admin, validateQuery(summaryQuery), controller.summary);
  return router;
}

module.exports = { createReportsRouter };
