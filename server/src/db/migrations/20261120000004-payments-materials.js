async function up({ context: sequelize }) {
  await sequelize.query(`
    CREATE TABLE payments (
      id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
      appointment_id BIGINT UNSIGNED NOT NULL,
      subtotal DECIMAL(10,2) NOT NULL,
      discount_percent DECIMAL(5,2) NOT NULL,
      amount DECIMAL(10,2) NOT NULL,
      method ENUM('cash','card') NOT NULL,
      paid_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      admin_id BIGINT UNSIGNED NOT NULL,
      PRIMARY KEY (id),
      UNIQUE KEY uq_payments_appointment (appointment_id),
      KEY idx_payments_paid_at (paid_at),
      CONSTRAINT fk_payments_appointment FOREIGN KEY (appointment_id) REFERENCES appointments (id) ON DELETE RESTRICT,
      CONSTRAINT fk_payments_admin FOREIGN KEY (admin_id) REFERENCES users (id) ON DELETE RESTRICT,
      CONSTRAINT chk_payments_subtotal CHECK (subtotal >= 0),
      CONSTRAINT chk_payments_discount CHECK (discount_percent BETWEEN 0 AND 100),
      CONSTRAINT chk_payments_amount CHECK (amount >= 0)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `);

  await sequelize.query(`
    CREATE TABLE materials (
      id INT UNSIGNED NOT NULL AUTO_INCREMENT,
      name VARCHAR(150) NOT NULL,
      unit VARCHAR(20) NOT NULL,
      stock_qty DECIMAL(12,3) NOT NULL DEFAULT 0,
      is_active TINYINT(1) NOT NULL DEFAULT 1,
      PRIMARY KEY (id)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `);

  await sequelize.query(`
    CREATE TABLE service_materials (
      service_id INT UNSIGNED NOT NULL,
      material_id INT UNSIGNED NOT NULL,
      quantity_per_service DECIMAL(12,3) NOT NULL,
      PRIMARY KEY (service_id, material_id),
      KEY idx_service_materials_material (material_id),
      CONSTRAINT fk_sm_service FOREIGN KEY (service_id) REFERENCES services (id) ON DELETE RESTRICT,
      CONSTRAINT fk_sm_material FOREIGN KEY (material_id) REFERENCES materials (id) ON DELETE RESTRICT,
      CONSTRAINT chk_sm_quantity CHECK (quantity_per_service > 0)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `);

  await sequelize.query(`
    CREATE TABLE material_movements (
      id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
      material_id INT UNSIGNED NOT NULL,
      appointment_id BIGINT UNSIGNED NULL,
      user_id BIGINT UNSIGNED NOT NULL,
      type ENUM('receipt','write_off','adjustment') NOT NULL,
      quantity DECIMAL(12,3) NOT NULL,
      created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (id),
      UNIQUE KEY uq_movements_appointment_material_type (appointment_id, material_id, type),
      KEY idx_movements_material (material_id),
      CONSTRAINT fk_movements_material FOREIGN KEY (material_id) REFERENCES materials (id) ON DELETE RESTRICT,
      CONSTRAINT fk_movements_appointment FOREIGN KEY (appointment_id) REFERENCES appointments (id) ON DELETE RESTRICT,
      CONSTRAINT fk_movements_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE RESTRICT
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `);
}

module.exports = { up };
