const { QueryTypes, Transaction } = require('sequelize');

const statuses = ['planned', 'in_progress', 'done', 'no_show', 'cancelled'];
const counts = statuses
  .map((status) => "COUNT(CASE WHEN status = '" + status + "' THEN 1 END) AS " + status)
  .join(', ');
const visitsInPeriod = 'start_at >= $start AND start_at < $end';
const paymentsInPeriod = 'paid_at >= $start AND paid_at < $end';

function createReportsRepository(sequelize) {
  const select = (sql, bind, transaction) =>
    sequelize.query(sql, { type: QueryTypes.SELECT, bind, transaction });
  const totals = async (sql, bind, tx) => (await select(sql, bind, tx))[0];

  return {
    snapshot: (read) =>
      sequelize.transaction(
        { isolationLevel: Transaction.ISOLATION_LEVELS.REPEATABLE_READ, readOnly: true },
        read,
      ),
    financial: ({ start, end }, tx) =>
      select(
        `
      SELECT CAST(DATE(CONVERT_TZ(paid_at, '+00:00', 'Europe/Kyiv')) AS CHAR) AS day,
            method, COUNT(*) AS payments, SUM(amount) AS revenue
      FROM payments
      WHERE ${paymentsInPeriod}
      GROUP BY day, method
      ORDER BY day, method
    `,
        { start, end },
        tx,
      ),
    masters: ({ start, end, from, to }, tx) =>
      select(
        `
      WITH visits AS (
        SELECT master_id, COUNT(*) AS visits, ${counts},
              SUM(CASE WHEN status <> 'cancelled' THEN TIMESTAMPDIFF(SECOND, start_at, end_at) ELSE 0 END) AS bookedSeconds
        FROM appointments WHERE ${visitsInPeriod}
        GROUP BY master_id
      ), income AS (
        SELECT a.master_id, SUM(p.amount) AS revenue
        FROM payments p JOIN appointments a ON a.id = p.appointment_id
        WHERE ${paymentsInPeriod}
        GROUP BY a.master_id
      ), shifts AS (
        SELECT master_id,
               SUM(TIMESTAMPDIFF(SECOND,
                 CONVERT_TZ(TIMESTAMP(work_date, start_time), 'Europe/Kyiv', '+00:00'),
                 CONVERT_TZ(TIMESTAMP(work_date, end_time), 'Europe/Kyiv', '+00:00')
               )) AS workingSeconds, COUNT(*) AS shifts
        FROM work_shifts
        WHERE type = 'working' AND work_date BETWEEN $from AND $to
        GROUP BY master_id
      )
      SELECT CAST(u.id AS CHAR) AS id, CONCAT_WS(' ', u.first_name, u.last_name) AS name,
            u.is_active AS isActive, visits.*, income.revenue, shifts.workingSeconds, shifts.shifts,
            ROUND(100.00 * visits.bookedSeconds / NULLIF(shifts.workingSeconds, 0), 2) AS loadPercent
      FROM users u
      LEFT JOIN visits ON visits.master_id = u.id
      LEFT JOIN income ON income.master_id = u.id
      LEFT JOIN shifts ON shifts.master_id = u.id
      WHERE u.role = 'master'
        AND (visits.master_id IS NOT NULL OR income.master_id IS NOT NULL OR shifts.master_id IS NOT NULL)
      ORDER BY u.last_name, u.first_name, u.id
    `,
        { start, end, from, to },
        tx,
      ),
    services: ({ start, end }, tx) =>
      select(
        `
      SELECT s.id, s.name, s.is_active AS isActive, summary.completed, summary.totalPrice
      FROM (
        SELECT i.service_id, COUNT(*) AS completed, SUM(i.price) AS totalPrice
        FROM appointments a JOIN appointment_items i ON i.appointment_id = a.id
        WHERE a.status = 'done' AND ${visitsInPeriod}
        GROUP BY i.service_id
      ) summary
      JOIN services s ON s.id = summary.service_id
      ORDER BY summary.completed DESC, s.name, s.id
    `,
        { start, end },
        tx,
      ),
    attendance: ({ start, end }, tx) =>
      totals(
        `
      SELECT COUNT(*) AS total, ${counts}
      FROM appointments WHERE ${visitsInPeriod}
    `,
        { start, end },
        tx,
      ),
    attendanceClients: ({ start, end }, tx) =>
      totals(
        `
      SELECT COUNT(*) AS total,
        COUNT(CASE WHEN EXISTS (
          SELECT 1 FROM appointments older
          WHERE older.client_id = active.client_id AND older.start_at < $start AND older.status <> 'cancelled'
        ) THEN 1 END) AS repeatClients
      FROM (
        SELECT DISTINCT client_id FROM appointments WHERE ${visitsInPeriod} AND status <> 'cancelled'
      ) active
    `,
        { start, end },
        tx,
      ),
    salonCounts: (tx) =>
      totals(
        `
      SELECT COUNT(CASE WHEN role = 'client' THEN 1 END) AS clients,
             COUNT(CASE WHEN role = 'master' AND is_active THEN 1 END) AS activeMasters
      FROM users WHERE role IN ('client', 'master')
    `,
        undefined,
        tx,
      ),
    dashboardRevenue: ({ start, end }, today, tx) =>
      totals(
        `
      SELECT COALESCE(SUM(amount), 0.00) AS monthRevenue,
             COALESCE(SUM(CASE WHEN paid_at >= $todayStart AND paid_at < $todayEnd THEN amount END), 0.00) AS todayRevenue
      FROM payments WHERE ${paymentsInPeriod}
    `,
        { start, end, todayStart: today.start, todayEnd: today.end },
        tx,
      ),
    dailyVisits: ({ start, end }, tx) =>
      select(
        `
      SELECT CAST(a.id AS CHAR) AS id, DATE_FORMAT(a.start_at, '%Y-%m-%dT%H:%i:%sZ') AS startAt, a.status,
             CONCAT_WS(' ', c.first_name, c.last_name) AS client,
             CONCAT_WS(' ', m.first_name, m.last_name) AS master,
             COALESCE((
               SELECT JSON_ARRAYAGG(s.name)
               FROM appointment_items i JOIN services s ON s.id = i.service_id
               WHERE i.appointment_id = a.id
             ), JSON_ARRAY()) AS services
      FROM appointments a JOIN users c ON c.id = a.client_id JOIN users m ON m.id = a.master_id
      WHERE ${visitsInPeriod}
      ORDER BY a.start_at, a.id
      LIMIT 10
    `,
        { start, end },
        tx,
      ),
  };
}

module.exports = { createReportsRepository, statuses };
