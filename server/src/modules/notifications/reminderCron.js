const { schedule } = require('node-cron');

function startReminderCron(enabled, run, log = console) {
  if (!enabled) return { stop: async () => {} };
  let pending;
  const task = schedule(
    '* * * * *',
    () => {
      pending = Promise.resolve()
        .then(() => run())
        .catch(() => {
          log.error('Не вдалося виконати перевірку нагадувань.');
        });
      return pending;
    },
    { name: 'salon-reminders', noOverlap: true, timezone: 'UTC' },
  );
  return {
    async stop() {
      task.destroy();
      await pending;
    },
  };
}

module.exports = { startReminderCron };
