const { AppError } = require('../../utils/AppError');
const { appointmentDateTime } = require('../appointments/appointmentView');
const { appointmentMail } = require('./mail');

const reminderWindows = [
  { flag: 'reminder24Sent', hours: 24 },
  { flag: 'reminder1Sent', hours: 1 },
];
const hourMs = 3600000;

function createNotificationsService({ repository, runTransaction, mailer, config, log = console }) {
  const queues = new WeakMap();
  const pending = new Set();

  async function transaction(work, readOnly) {
    const deliveries = [];
    const result = await runTransaction(async (tx) => {
      queues.set(tx, deliveries);
      try {
        return await work(tx);
      } finally {
        queues.delete(tx);
      }
    }, readOnly);
    for (const message of deliveries) {
      const sent = Promise.resolve()
        .then(() => mailer.send(message))
        .catch(() => {
          log.error('Не вдалося доставити сповіщення електронною поштою.');
        })
        .finally(() => pending.delete(sent));
      pending.add(sent);
    }
    return result;
  }

  async function save(type, event, appointment, message, tx, hours) {
    await repository.save(type, appointment, message, tx);
    const deliveries = queues.get(tx);
    if (!mailer || !deliveries) return;
    const details = await repository.mailDetails(appointment.id, tx);
    if (details?.client.email) deliveries.push(appointmentMail(event, details, config, hours));
  }

  return {
    transaction,
    confirmation: (visit, message, tx, event = 'confirmation') =>
      save('confirmation', event, visit, message, tx),
    cancellation: (visit, message, tx) => save('cancellation', 'cancellation', visit, message, tx),
    async list(userId, { type, page = 1, pageSize = config.PAGE_SIZE }) {
      const { rows, count } = await repository.list(userId, type, (page - 1) * pageSize, pageSize);
      return { items: rows, total: count, page, pageSize };
    },
    async readOne(userId, id) {
      if (!(await repository.readOne(userId, id))) {
        throw new AppError(404, 'NOT_FOUND', 'Сповіщення не знайдено');
      }
    },
    readAll: repository.readAll,
    async remind(timestamp = Date.now()) {
      const now = new Date(timestamp);
      for (const { flag, hours } of reminderWindows) {
        const end = new Date(now.getTime() + hours * hourMs);
        const visits = await repository.due(flag, now, end);
        for (const { id } of visits) {
          try {
            await transaction(async (tx) => {
              const visit = await repository.claimReminder(id, flag, now, end, tx);
              if (!visit) return;
              const message =
                'Нагадуємо про візит на ' +
                appointmentDateTime(visit.startAt) +
                ' (нагадування за ' +
                hours +
                (hours === 1 ? ' годину).' : ' години).');
              await save('reminder', 'reminder', visit, message, tx, hours);
            });
          } catch {
            log.error('Не вдалося зберегти нагадування про візит.');
          }
        }
      }
    },
    async drain() {
      while (pending.size) await Promise.all(pending);
    },
  };
}

module.exports = { createNotificationsService };
