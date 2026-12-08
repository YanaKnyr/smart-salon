async function up({ context: sequelize }) {
  await sequelize.query(`
    CREATE TABLE users (
      id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
      role ENUM('client','master','admin') NOT NULL,
      first_name VARCHAR(100) NOT NULL,
      last_name VARCHAR(100) NOT NULL,
      phone VARCHAR(20) NOT NULL,
      email VARCHAR(255) NULL,
      password_hash VARCHAR(255) NULL,
      discount_percent DECIMAL(5,2) NOT NULL DEFAULT 0,
      bio TEXT NULL,
      is_active TINYINT(1) NOT NULL DEFAULT 1,
      failed_login_count TINYINT UNSIGNED NOT NULL DEFAULT 0,
      locked_until DATETIME NULL,
      must_change_password TINYINT(1) NOT NULL DEFAULT 0,
      created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (id),
      UNIQUE KEY uq_users_phone (phone),
      UNIQUE KEY uq_users_email (email),
      KEY idx_users_role (role),
      CONSTRAINT chk_users_discount CHECK (discount_percent BETWEEN 0 AND 100)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `);
}

module.exports = { up };
