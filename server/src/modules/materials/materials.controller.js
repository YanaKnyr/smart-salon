function createMaterialsController(service) {
  return {
    async list(req, res) {
      res.json(await service.list(req.validatedQuery));
    },
    async create(req, res) {
      res.status(201).json(await service.create(req.body, req.auth.id));
    },
    async update(req, res) {
      res.json(await service.update(req.validatedParams.id, req.body, req.auth.id));
    },
    async history(req, res) {
      res.json(await service.history(req.validatedParams.id, req.validatedQuery));
    },
    async move(req, res) {
      res.status(201).json(await service.move(req.validatedParams.id, req.body, req.auth.id));
    },
    async norms(req, res) {
      res.json(await service.norms(req.validatedParams.id));
    },
    async replaceNorms(req, res) {
      res.json(await service.replaceNorms(req.validatedParams.id, req.body.materials, req.auth.id));
    },
  };
}

module.exports = { createMaterialsController };
