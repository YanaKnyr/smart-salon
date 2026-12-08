function createNotificationsController(service) {
  return {
    async list(req, res) {
      res.set('Cache-Control', 'no-store');
      res.json(await service.list(req.auth.id, req.validatedQuery));
    },
    async read(req, res) {
      await service.readOne(req.auth.id, req.validatedParams.id);
      res.status(204).end();
    },
    async readAll(req, res) {
      await service.readAll(req.auth.id);
      res.status(204).end();
    },
  };
}

module.exports = { createNotificationsController };
