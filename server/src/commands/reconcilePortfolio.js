const { loadConfig } = require('../config');
const { createSequelize } = require('../db/sequelize');
const { defineModels } = require('../db/models');
const { AppError } = require('../utils/AppError');
const { createPortfolioRecoveryRepository } = require('../modules/portfolio/portfolio.repository');
const { reconcilePortfolio } = require('../modules/portfolio/portfolio.recovery');

async function main() {
  const args = process.argv.slice(2);
  const apply = args.includes('--apply');
  const writersStopped = args.includes('--writers-stopped');
  if (
    args.some((arg) => !['--apply', '--writers-stopped'].includes(arg)) ||
    apply !== writersStopped
  ) {
    throw new AppError(
      400,
      'PORTFOLIO_RECOVERY_USAGE',
      'Запустіть без параметрів для перевірки або вкажіть --apply --writers-stopped',
    );
  }
  const config = loadConfig();
  const sequelize = createSequelize(config);
  try {
    const { PortfolioPhoto } = defineModels(sequelize);
    const report = await reconcilePortfolio({
      uploadDir: config.UPLOAD_DIR,
      repository: createPortfolioRecoveryRepository({ sequelize, PortfolioPhoto }),
      apply,
      writersStopped,
    });
    console.log(JSON.stringify(report, null, 2));
  } finally {
    await sequelize.close();
  }
}

main().catch((error) => {
  console.error(
    error instanceof AppError
      ? error.message
      : 'Не вдалося завершити перевірку портфоліо. Перевірте доступ до MySQL і файлового сховища.',
  );
  process.exitCode = 1;
});
