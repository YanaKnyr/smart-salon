const { Sequelize } = require('sequelize');

function createSequelize(config) {
  return new Sequelize(config.DB_NAME, config.DB_USER, config.DB_PASSWORD, {
    dialect: 'mysql',
    host: config.DB_HOST,
    port: config.DB_PORT,
    timezone: '+00:00',
    pool: { max: config.DB_POOL_MAX, acquire: config.DB_POOL_ACQUIRE_TIMEOUT_MS },
    dialectOptions: { connectTimeout: 2000 },
    logging: false,
  });
}

module.exports = { createSequelize };
