async function up({ context: sequelize }) {
  await sequelize.query(`
    ALTER TABLE appointments
      ADD INDEX idx_appointments_report_start (start_at, status),
      ADD INDEX idx_appointments_report_client (client_id, start_at, status)
  `);
}

module.exports = { up };
