function createClientsController(service) {
  return {
    async list(req, res) {
      res.json(await service.list(req.validatedQuery));
    },
    async detail(req, res) {
      res.json(await service.detail(req.validatedParams.id));
    },
    async history(req, res) {
      res.json(await service.history(req.validatedParams?.id ?? req.auth.id, req.validatedQuery));
    },
    async create(req, res) {
      res.status(201).json(await service.create(req.body, req.auth.id));
    },
    async update(req, res) {
      res.json(await service.update(req.validatedParams.id, req.body, req.auth.id));
    },
    async discount(req, res) {
      res.json(
        await service.update(req.validatedParams.id, req.body, req.auth.id, 'discount_change'),
      );
    },
  };
}

module.exports = { createClientsController };
