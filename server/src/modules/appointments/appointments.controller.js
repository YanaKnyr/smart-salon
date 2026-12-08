function createAppointmentsController(service) {
  return {
    async create(req, res) {
      res.status(201).json(await service.create(req.body, req.auth));
    },
    async list(req, res) {
      res.set('Cache-Control', 'no-store');
      res.json(await service.list(req.validatedQuery, req.auth));
    },
    async detail(req, res) {
      res.set('Cache-Control', 'no-store');
      res.json(await service.detail(req.validatedParams.id, req.auth));
    },
    async schedule(req, res) {
      res.set('Cache-Control', 'no-store');
      res.json(
        await service.schedule(
          req.validatedParams?.id ?? req.auth.id,
          req.validatedQuery,
          req.auth,
        ),
      );
    },
    async status(req, res) {
      res.json(await service.status(req.validatedParams.id, req.body.status, req.auth));
    },
    async cancel(req, res) {
      await service.cancel(req.validatedParams.id, req.auth);
      res.status(204).end();
    },
    async reschedule(req, res) {
      res.json(await service.reschedule(req.validatedParams.id, req.body, req.auth));
    },
  };
}

module.exports = { createAppointmentsController };
