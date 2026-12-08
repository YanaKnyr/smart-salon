function createPaymentsController(service) {
  return {
    async preview(req, res) {
      res.set('Cache-Control', 'no-store');
      res.json(await service.preview(req.validatedParams.id));
    },
    async create(req, res) {
      res
        .status(201)
        .json(await service.create(req.validatedParams.id, req.body.method, req.auth.id));
    },
  };
}

module.exports = { createPaymentsController };
