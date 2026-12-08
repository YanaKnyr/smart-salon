function createCatalogController(service) {
  return {
    async listCategories(req, res) {
      res.json(await service.listCategories(req.validatedQuery));
    },
    async listServices(req, res) {
      res.json(await service.listServices(req.validatedQuery));
    },
    async createCategory(req, res) {
      res.status(201).json(await service.createCategory(req.body, req.auth.id));
    },
    async createService(req, res) {
      res.status(201).json(await service.createService(req.body, req.auth.id));
    },
    async updateCategory(req, res) {
      res.json(await service.updateCategory(req.validatedParams.id, req.body, req.auth.id));
    },
    async updateService(req, res) {
      res.json(await service.updateService(req.validatedParams.id, req.body, req.auth.id));
    },
  };
}

module.exports = { createCatalogController };
