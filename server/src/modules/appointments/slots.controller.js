function createSlotsController(service) {
  return async (req, res) => {
    res.set('Cache-Control', 'no-store');
    res.json(await service.list(req.validatedQuery, req.auth));
  };
}

module.exports = { createSlotsController };
