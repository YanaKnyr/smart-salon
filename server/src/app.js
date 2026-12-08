const express = require('express');
const cookieParser = require('cookie-parser');
const helmet = require('helmet');
const { createAuthRouter } = require('./modules/auth/auth.routes');
const { createCatalogRouter } = require('./modules/catalog/catalog.routes');
const { createStaffRouter } = require('./modules/staff/staff.routes');
const { createShiftsRouter } = require('./modules/shifts/shifts.routes');
const { createSlotsRouter } = require('./modules/appointments/slots.routes');
const { createAppointmentsRouter } = require('./modules/appointments/appointments.routes');
const { createClientsRouter } = require('./modules/clients/clients.routes');
const { createPaymentsRouter } = require('./modules/payments/payments.routes');
const { createMaterialsRouter } = require('./modules/materials/materials.routes');
const { createPortfolioRouter } = require('./modules/portfolio/portfolio.routes');
const { createNotificationsRouter } = require('./modules/notifications/notifications.routes');
const { createReportsRouter } = require('./modules/reports/reports.routes');
const { createRateLimiters } = require('./middleware/rateLimit');
const { requireSameOrigin } = require('./middleware/requestOrigin');
const { createHealthRouter } = require('./routes/health');
const { notFound, errorHandler } = require('./middleware/errorHandler');
const { createTokens } = require('./utils/tokens');

function createApp({
  checkDb,
  config,
  authService,
  catalogService,
  staffService,
  shiftsService,
  slotsService,
  appointmentsService,
  clientsService,
  paymentsService,
  materialsService,
  portfolioService,
  notificationsService,
  reportsService,
}) {
  const app = express();
  const limits = createRateLimiters(config);
  const tokens = createTokens(config);
  app.disable('x-powered-by');
  app.set('trust proxy', 1);
  app.use(helmet());
  app.use('/api', createHealthRouter(checkDb));
  app.use('/api', limits.general, requireSameOrigin, cookieParser());
  app.get('/api/salon', (_req, res) => {
    res.json({
      name: config.SALON_NAME,
      address: config.SALON_ADDRESS,
      phone: config.SALON_PHONE,
      hours: config.SALON_HOURS,
    });
  });
  app.use(
    '/api/auth',
    express.json({ limit: '16kb' }),
    createAuthRouter({
      authService,
      tokens,
      authLimiter: limits.auth,
    }),
  );
  app.use('/api', createCatalogRouter({ authService, tokens, catalogService }));
  app.use('/api', createMaterialsRouter({ authService, tokens, materialsService }));
  if (portfolioService)
    app.use('/api/masters', createPortfolioRouter({ authService, tokens, portfolioService }));
  app.use('/api/masters', createStaffRouter({ authService, tokens, staffService }));
  app.use('/api', createShiftsRouter({ authService, tokens, shiftsService }));
  app.use('/api', createSlotsRouter({ authService, tokens, slotsService }));
  app.use('/api', createAppointmentsRouter({ authService, tokens, appointmentsService }));
  app.use('/api/clients', createClientsRouter({ authService, tokens, clientsService }));
  if (notificationsService)
    app.use(
      '/api/notifications',
      createNotificationsRouter({ authService, tokens, notificationsService }),
    );
  app.use('/api/appointments', createPaymentsRouter({ authService, tokens, paymentsService }));
  if (reportsService) app.use('/api', createReportsRouter({ authService, tokens, reportsService }));
  app.use(notFound);
  app.use(errorHandler);
  return app;
}

module.exports = { createApp };
