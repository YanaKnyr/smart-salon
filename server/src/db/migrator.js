const path = require('node:path');
const { QueryTypes } = require('sequelize');
const { Umzug } = require('umzug');

function createMigrator(sequelize, logger = console) {
  return new Umzug({
    migrations: { glob: ['*.js', { cwd: path.join(__dirname, 'migrations') }] },
    context: sequelize,
    storage: {
      async executed() {
        const rows = await sequelize.query('SELECT name FROM SequelizeMeta ORDER BY name', {
          type: QueryTypes.SELECT,
        });
        return rows.map(({ name }) => name);
      },
      async logMigration({ name }) {
        await sequelize.query('INSERT INTO SequelizeMeta (name) VALUES ($name)', {
          bind: { name },
        });
      },
      async unlogMigration({ name }) {
        await sequelize.query('DELETE FROM SequelizeMeta WHERE name = $name', {
          bind: { name },
        });
      },
    },
    logger,
  });
}

async function migrateDatabase(sequelize, logger) {
  return sequelize.transaction(async (transaction) => {
    const options = { transaction, type: QueryTypes.SELECT, plain: true };
    const lockKey = "SHA2(CONCAT(DATABASE(), ':smart-salon:migrations'), 256)";
    const { acquired } = await sequelize.query(
      `SELECT GET_LOCK(${lockKey}, 30) AS acquired`,
      options,
    );

    if (acquired !== 1) {
      throw new Error('Не вдалося отримати блокування для міграцій БД.');
    }

    try {
      await sequelize.query(`
        CREATE TABLE IF NOT EXISTS SequelizeMeta (
          name VARCHAR(255) NOT NULL PRIMARY KEY
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
      `);
      return await createMigrator(sequelize, logger).up();
    } finally {
      await sequelize.query(`SELECT RELEASE_LOCK(${lockKey})`, options);
    }
  });
}

module.exports = { migrateDatabase };
