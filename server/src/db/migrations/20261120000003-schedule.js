async function up({ context: sequelize }) {
  await sequelize.query(`
    CREATE TABLE work_shifts (
      id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
      master_id BIGINT UNSIGNED NOT NULL,
      work_date DATE NOT NULL,
      start_time TIME NOT NULL,
      end_time TIME NOT NULL,
      PRIMARY KEY (id),
      UNIQUE KEY uq_work_shifts_master_date (master_id, work_date),
      CONSTRAINT fk_shifts_master FOREIGN KEY (master_id) REFERENCES users (id) ON DELETE RESTRICT,
      CONSTRAINT chk_shifts_time CHECK (end_time > start_time)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `);

  await sequelize.query(`
    CREATE TABLE appointments (
      id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
      client_id BIGINT UNSIGNED NOT NULL,
      master_id BIGINT UNSIGNED NOT NULL,
      start_at DATETIME NOT NULL,
      end_at DATETIME NOT NULL,
      status ENUM('planned','in_progress','done','no_show','cancelled') NOT NULL DEFAULT 'planned',
      price DECIMAL(10,2) NOT NULL,
      actual_start_at DATETIME NULL,
      actual_end_at DATETIME NULL,
      reminder24_sent TINYINT(1) NOT NULL DEFAULT 0,
      reminder1_sent TINYINT(1) NOT NULL DEFAULT 0,
      active_start DATETIME GENERATED ALWAYS AS
        (CASE WHEN status = 'cancelled' THEN NULL ELSE start_at END) STORED,
      created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (id),
      UNIQUE KEY uq_appointments_master_active_start (master_id, active_start),
      KEY idx_appointments_master_start (master_id, start_at),
      KEY idx_appointments_client (client_id),
      KEY idx_appointments_status (status),
      CONSTRAINT fk_appointments_client FOREIGN KEY (client_id) REFERENCES users (id) ON DELETE RESTRICT,
      CONSTRAINT fk_appointments_master FOREIGN KEY (master_id) REFERENCES users (id) ON DELETE RESTRICT,
      CONSTRAINT chk_appointments_time CHECK (end_at > start_at),
      CONSTRAINT chk_appointments_price CHECK (price >= 0)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `);

  await sequelize.query(`
    CREATE TABLE appointment_items (
      id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
      appointment_id BIGINT UNSIGNED NOT NULL,
      service_id INT UNSIGNED NOT NULL,
      duration_min SMALLINT UNSIGNED NOT NULL,
      price DECIMAL(10,2) NOT NULL,
      position TINYINT UNSIGNED NOT NULL,
      PRIMARY KEY (id),
      KEY idx_items_appointment (appointment_id),
      KEY idx_items_service (service_id),
      CONSTRAINT fk_items_appointment FOREIGN KEY (appointment_id) REFERENCES appointments (id) ON DELETE RESTRICT,
      CONSTRAINT fk_items_service FOREIGN KEY (service_id) REFERENCES services (id) ON DELETE RESTRICT,
      CONSTRAINT chk_items_duration CHECK (duration_min >= 15),
      CONSTRAINT chk_items_price CHECK (price >= 0)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `);
}

module.exports = { up };
