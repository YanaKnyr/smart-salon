async function up({ context: sequelize }) {
  await sequelize.query(`
    ALTER TABLE work_shifts
      DROP CHECK chk_shifts_time,
      ADD COLUMN type ENUM('working','day_off','vacation','sick_leave') NOT NULL DEFAULT 'working',
      MODIFY start_time TIME NULL,
      MODIFY end_time TIME NULL,
      ADD CONSTRAINT chk_shifts_time CHECK (
        (type = 'working' AND start_time IS NOT NULL AND end_time IS NOT NULL AND end_time > start_time)
        OR (type <> 'working' AND start_time IS NULL AND end_time IS NULL)
      )
  `);
}

module.exports = { up };
