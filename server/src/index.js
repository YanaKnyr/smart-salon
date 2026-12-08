const { once } = require('node:events');
const { createApp } = require('./app');
const { ConfigError, loadConfig } = require('./config');
const { bootstrapAdmin } = require('./db/bootstrapAdmin');
const { migrateDatabase } = require('./db/migrator');
const { defineModels } = require('./db/models');
const { createSequelize } = require('./db/sequelize');
const { createAuthRepository } = require('./modules/auth/auth.repository');
const { createAuthService } = require('./modules/auth/auth.service');
const { createCatalogRepository } = require('./modules/catalog/catalog.repository');
const { createCatalogService } = require('./modules/catalog/catalog.service');
const { createStaffRepository } = require('./modules/staff/staff.repository');
const { createStaffService } = require('./modules/staff/staff.service');
const { createShiftsRepository } = require('./modules/shifts/shifts.repository');
const { createShiftsService } = require('./modules/shifts/shifts.service');
const { createAppointmentsRepository } = require('./modules/appointments/appointments.repository');
const { createCancelForShiftService } = require('./modules/appointments/cancelForShift.service');
const { createSlotsService } = require('./modules/appointments/slots.service');
const { createAppointmentsService } = require('./modules/appointments/appointments.service');
const { createClientsRepository } = require('./modules/clients/clients.repository');
const { createClientsService } = require('./modules/clients/clients.service');
const { createPaymentsRepository } = require('./modules/payments/payments.repository');
const { createPaymentsService } = require('./modules/payments/payments.service');
const { createMaterialsRepository } = require('./modules/materials/materials.repository');
const { createMaterialsService } = require('./modules/materials/materials.service');
const { createPortfolioRepository } = require('./modules/portfolio/portfolio.repository');
const { createPortfolioService } = require('./modules/portfolio/portfolio.service');
const { createPhotoFiles } = require('./modules/portfolio/photoFiles');
const {
  createNotificationsRepository,
} = require('./modules/notifications/notifications.repository');
const { createNotificationsService } = require('./modules/notifications/notifications.service');
const { createMailer } = require('./modules/notifications/mail');
const { startReminderCron } = require('./modules/notifications/reminderCron');
const { createReportsRepository } = require('./modules/reports/reports.repository');
const { createReportsService } = require('./modules/reports/reports.service');
const { AppError } = require('./utils/AppError');
const { createShutdown } = require('./shutdown');

async function start() {
  const config = loadConfig();
  const sequelize = createSequelize(config);
  let server;
  let notifications;
  let reminders;
  const mailer = createMailer(config);

  try {
    await sequelize.authenticate();
    await migrateDatabase(sequelize);
    const models = defineModels(sequelize);
    const repository = createAuthRepository({ sequelize, models });
    await bootstrapAdmin(repository, config);
    const authService = await createAuthService({ repository, config });

    const catalogRepository = createCatalogRepository({ sequelize, models });
    const catalogService = createCatalogService({ repository: catalogRepository, config });
    const staffRepository = createStaffRepository({ sequelize, models });
    const portfolioService = createPortfolioService({
      repository: createPortfolioRepository({ models, staff: staffRepository }),
      files: createPhotoFiles(config.UPLOAD_DIR),
    });
    const shiftsRepository = createShiftsRepository({ sequelize, models });
    const appointmentsRepository = createAppointmentsRepository(models);
    const materialsService = createMaterialsService({
      repository: createMaterialsRepository({ sequelize, models }),
      config,
    });
    notifications = createNotificationsService({
      repository: createNotificationsRepository(models),
      runTransaction: shiftsRepository.transaction,
      config,
      mailer,
    });
    const cancellations = createCancelForShiftService({
      repository: appointmentsRepository,
      notifications,
    });
    const shiftsService = createShiftsService({
      repository: shiftsRepository,
      staffRepository,
      cancellations,
      notifications,
      config,
    });
    const appointmentsService = createAppointmentsService({
      repository: appointmentsRepository,
      catalog: catalogRepository,
      staff: staffRepository,
      shifts: shiftsRepository,
      notifications,
      materials: materialsService,
      cancellations,
      config,
    });
    const app = createApp({
      checkDb: () => sequelize.authenticate(),
      config,
      authService,
      catalogService,
      staffService: createStaffService({
        repository: staffRepository,
        portfolio: portfolioService,
        config,
      }),
      portfolioService,
      shiftsService,
      slotsService: createSlotsService({
        catalog: catalogRepository,
        staff: staffRepository,
        shifts: shiftsRepository,
        appointments: appointmentsRepository,
        config,
      }),
      appointmentsService,
      materialsService,
      notificationsService: notifications,
      clientsService: createClientsService({
        repository: createClientsRepository({ sequelize, models }),
        appointments: appointmentsService,
        config,
      }),
      paymentsService: createPaymentsService(createPaymentsRepository({ sequelize, models })),
      reportsService: createReportsService({ repository: createReportsRepository(sequelize) }),
    });
    server = app.listen(config.PORT);
    await once(server, 'listening');
    reminders = startReminderCron(config.RUN_CRON, notifications.remind);
    console.log(`API слухає порт ${config.PORT}`);
  } catch (error) {
    await reminders?.stop();
    await mailer?.close();
    await sequelize.close();
    throw error;
  }

  const shutdown = createShutdown({ server, reminders, notifications, mailer, sequelize });
  let stopping = false;
  function stop() {
    if (stopping) return;
    stopping = true;
    void shutdown().catch(() => {
      console.error('Не вдалося коректно зупинити API.');
      process.exitCode = 1;
    });
  }
  process.on('SIGTERM', stop);
  process.on('SIGINT', stop);
}

start().catch((error) => {
  const reason =
    error instanceof ConfigError || error instanceof AppError
      ? error.message
      : 'перевірте підключення до БД, міграції та налаштування запуску.';
  console.error(`Не вдалося запустити API: ${reason}`);
  process.exitCode = 1;
});
