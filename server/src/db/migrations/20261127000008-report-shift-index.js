async function up({ context: sequelize }) {
  await sequelize.query(`
    ALTER TABLE work_shifts ADD INDEX idx_work_shifts_report_date (type, work_date)
  `);
}

module.exports = { up };
