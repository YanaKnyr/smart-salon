const { Router } = require('express');

function createHealthRouter(checkDb) {
  const router = Router();

  router.get('/health', async (_req, res) => {
    let timeout;
    res.set('Cache-Control', 'no-store');

    try {
      await Promise.race([
        checkDb(),
        new Promise((_, reject) => {
          timeout = setTimeout(() => reject(new Error('Час перевірки БД вичерпано')), 2000);
        }),
      ]);
      res.json({ status: 'ok', db: 'up' });
    } catch {
      res.status(503).json({ status: 'degraded', db: 'down' });
    } finally {
      clearTimeout(timeout);
    }
  });

  return router;
}

module.exports = { createHealthRouter };
