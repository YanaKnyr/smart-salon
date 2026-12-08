function createShiftsController(service) {
  return {
    async list(req, res) {
      res.json(await service.list(req.validatedParams.id, req.validatedQuery, req.auth));
    },
    async create(req, res) {
      res.json(await service.create(req.body, req.auth.id));
    },
    async remove(req, res) {
      await service.remove(
        req.validatedParams.id,
        req.validatedQuery.cancelAppointments,
        req.auth.id,
      );
      res.status(204).end();
    },
  };
}

module.exports = { createShiftsController };
