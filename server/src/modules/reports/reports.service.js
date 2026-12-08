const { AppError } = require('../../utils/AppError');
const { localDate } = require('../shifts/shiftDates');
const { dashboardDates, periodBounds } = require('./reportPeriod');
const { statuses } = require('./reports.repository');

const paymentMethods = ['cash', 'card'];

function toCents(money) {
  const [integer, fraction = ''] = String(money ?? '0').split('.');
  return BigInt(integer) * 100n + BigInt(fraction.padEnd(2, '0'));
}

function decimal(cents) {
  return String(cents / 100n) + '.' + String(cents % 100n).padStart(2, '0');
}

function averageCheck(revenue, payments) {
  const divisor = BigInt(payments);
  return decimal(divisor === 0n ? 0n : (revenue + divisor / 2n) / divisor);
}

function zoneDataError() {
  return new AppError(
    503,
    'REPORT_TIME_ZONE_UNAVAILABLE',
    'Не вдалося визначити київський час для звіту. Зверніться до адміністратора системи.',
  );
}

function financialTotals(rows, period) {
  const methods = new Map(paymentMethods.map((method) => [method, { payments: 0, cents: 0n }]));
  const days = new Map();
  let payments = 0;
  let revenue = 0n;
  for (const row of rows) {
    if (!row.day || row.day < period.from || row.day > period.to) throw zoneDataError();
    const count = Number(row.payments);
    const cents = toCents(row.revenue);
    const method = methods.get(row.method);
    method.payments += count;
    method.cents += cents;
    const day = days.get(row.day) ?? { payments: 0, cents: 0n };
    day.payments += count;
    day.cents += cents;
    days.set(row.day, day);
    payments += count;
    revenue += cents;
  }

  const byDay = [];
  if (rows.length) {
    for (
      let date = localDate(period.from);
      date.toISODate() <= period.to;
      date = date.plus({ days: 1 })
    ) {
      const day = date.toISODate();
      const value = days.get(day);
      byDay.push({ day, payments: value?.payments ?? 0, revenue: decimal(value?.cents ?? 0n) });
    }
  }
  return {
    revenue: decimal(revenue),
    payments,
    averageCheck: averageCheck(revenue, payments),
    byDay,
    byMethod: rows.length
      ? paymentMethods.map((method) => ({
          method,
          payments: methods.get(method).payments,
          revenue: decimal(methods.get(method).cents),
        }))
      : [],
  };
}

const statusTotals = (row) =>
  Object.fromEntries(statuses.map((status) => [status, Number(row[status] ?? 0)]));

function createReportsService({ repository, now = Date.now }) {
  const load = {
    financial: async (period, tx) =>
      financialTotals(await repository.financial(period, tx), period),
    masters: async (period, tx) => ({
      items: (await repository.masters(period, tx)).map((row) => {
        if (row.shifts && row.workingSeconds == null) throw zoneDataError();
        return {
          id: row.id,
          name: row.name,
          isActive: Boolean(row.isActive),
          total: Number(row.visits ?? 0),
          byStatus: statusTotals(row),
          revenue: decimal(toCents(row.revenue)),
          bookedSeconds: Number(row.bookedSeconds ?? 0),
          workingSeconds: Number(row.workingSeconds ?? 0),
          loadPercent: Number(row.loadPercent ?? 0),
        };
      }),
    }),
    services: async (period, tx) => ({
      items: (await repository.services(period, tx)).map((row) => ({
        ...row,
        isActive: Boolean(row.isActive),
        completed: Number(row.completed),
        totalPrice: decimal(toCents(row.totalPrice)),
      })),
    }),
    attendance: async (period, tx) => {
      const row = await repository.attendance(period, tx);
      const total = Number(row.total);
      const clients = await repository.attendanceClients(period, tx);
      return {
        total,
        byStatus: total ? statusTotals(row) : {},
        newClients: Number(clients.total) - Number(clients.repeatClients),
        repeatClients: Number(clients.repeatClients),
      };
    },
  };

  return {
    report(type, { from, to }) {
      const period = { from, to };
      return repository.snapshot(async (tx) => ({
        period,
        ...(await load[type](periodBounds(period), tx)),
      }));
    },
    summary(filters) {
      const { date, month } = dashboardDates(now());
      const period = filters.from ? { from: filters.from, to: filters.to } : month;
      const bounds = periodBounds(period);
      const today = periodBounds({ from: date, to: date });
      return repository.snapshot(async (tx) => {
        const financial = await load.financial(bounds, tx);
        const attendance = await load.attendance(bounds, tx);
        const masters = await load.masters(bounds, tx);
        const services = await load.services(bounds, tx);
        const counts = await repository.salonCounts(tx);
        const revenue = await repository.dashboardRevenue(periodBounds(month), today, tx);
        const todaysVisits = await repository.dailyVisits(today, tx);
        return {
          period,
          financial,
          attendance,
          masters,
          services,
          today: {
            date,
            appointments: Number((await repository.attendance(today, tx)).total),
            revenue: decimal(toCents(revenue.todayRevenue)),
            visits: todaysVisits,
          },
          salon: {
            clients: Number(counts.clients),
            activeMasters: Number(counts.activeMasters),
            monthRevenue: decimal(toCents(revenue.monthRevenue)),
          },
        };
      });
    },
  };
}

module.exports = { createReportsService, financialTotals, averageCheck };
