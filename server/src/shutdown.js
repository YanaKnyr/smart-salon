function createShutdown({ server, reminders, notifications, mailer, sequelize }) {
  let shutdown;
  async function close() {
    const http = new Promise((resolve, reject) => {
      server.close((error) => (error ? reject(error) : resolve()));
    });
    const cron = Promise.resolve().then(() => reminders.stop());
    const results = await Promise.allSettled([http, cron]);
    try {
      await notifications.drain();
    } finally {
      try {
        await mailer?.close();
      } finally {
        await sequelize.close();
      }
    }
    const failure = results.find(({ status }) => status === 'rejected');
    if (failure) throw failure.reason;
  }
  return () => (shutdown ??= close());
}

module.exports = { createShutdown };
