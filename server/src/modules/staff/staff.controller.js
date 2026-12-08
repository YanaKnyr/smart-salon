function createStaffController(staff) {
  return {
    async list(req, res) {
      res.json(await staff.list(req.validatedQuery));
    },
    async view(req, res) {
      res.json(await staff.view(req.validatedParams.id));
    },
    async create(req, res) {
      res.status(201).json(await staff.create(req.body, req.auth.id));
    },
    async update(req, res) {
      res.json(await staff.update(req.validatedParams.id, req.body, req.auth.id));
    },
    async setServices(req, res) {
      res.json(await staff.setServices(req.validatedParams.id, req.body.serviceIds, req.auth.id));
    },
    async deactivate(req, res) {
      await staff.deactivate(req.validatedParams.id, req.auth.id);
      res.status(204).end();
    },
    async resetPassword(req, res) {
      await staff.resetPassword(req.validatedParams.id, req.body.temporaryPassword, req.auth.id);
      res.status(204).end();
    },
  };
}

module.exports = { createStaffController };
