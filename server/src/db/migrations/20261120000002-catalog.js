async function up({ context: sequelize }) {
  await sequelize.query(`
    CREATE TABLE service_categories (
      id INT UNSIGNED NOT NULL AUTO_INCREMENT,
      name VARCHAR(100) NOT NULL,
      is_active TINYINT(1) NOT NULL DEFAULT 1,
      PRIMARY KEY (id),
      UNIQUE KEY uq_service_categories_name (name)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `);

  await sequelize.query(`
    CREATE TABLE services (
      id INT UNSIGNED NOT NULL AUTO_INCREMENT,
      category_id INT UNSIGNED NOT NULL,
      name VARCHAR(150) NOT NULL,
      description TEXT NULL,
      duration_min SMALLINT UNSIGNED NOT NULL,
      price DECIMAL(10,2) NOT NULL,
      is_active TINYINT(1) NOT NULL DEFAULT 1,
      PRIMARY KEY (id),
      KEY idx_services_category (category_id),
      CONSTRAINT fk_services_category FOREIGN KEY (category_id) REFERENCES service_categories (id) ON DELETE RESTRICT,
      CONSTRAINT chk_services_duration CHECK (duration_min >= 15),
      CONSTRAINT chk_services_price CHECK (price >= 0)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `);

  await sequelize.query(`
    CREATE TABLE master_services (
      master_id BIGINT UNSIGNED NOT NULL,
      service_id INT UNSIGNED NOT NULL,
      PRIMARY KEY (master_id, service_id),
      KEY idx_master_services_service (service_id),
      CONSTRAINT fk_ms_master FOREIGN KEY (master_id) REFERENCES users (id) ON DELETE RESTRICT,
      CONSTRAINT fk_ms_service FOREIGN KEY (service_id) REFERENCES services (id) ON DELETE RESTRICT
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `);
}

module.exports = { up };
