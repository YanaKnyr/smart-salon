function createPortfolioController(service) {
  return {
    async profile(req, res) {
      res.set('Cache-Control', 'no-store');
      res.json(await service.profile(req.auth.id));
    },
    async bio(req, res) {
      res.json(await service.bio(req.auth.id, req.body.bio));
    },
    async add(req, res) {
      res.status(201).json(await service.add(req.auth.id, req.file?.buffer));
    },
    async reorder(req, res) {
      res.json(await service.reorder(req.auth.id, req.body.photoIds));
    },
    async remove(req, res) {
      await service.remove(req.auth.id, req.validatedParams.id);
      res.status(204).end();
    },
  };
}
module.exports = { createPortfolioController };
