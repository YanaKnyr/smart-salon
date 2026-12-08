function createAuthController({ authService, tokens }) {
  return {
    async register(req, res) {
      const user = await authService.register(req.body);
      res.status(201).json(user);
    },
    async login(req, res) {
      const user = await authService.login(req.body);
      res.cookie('token', tokens.sign(user), { ...tokens.cookie, maxAge: tokens.maxAge });
      res.json(user);
    },
    me(req, res) {
      res.json(req.auth);
    },
    async updateProfile(req, res) {
      res.json(await authService.updateProfile(req.auth.id, req.body));
    },
    async logout(req, res) {
      await authService.logout(req.auth.id);
      res.clearCookie('token', tokens.cookie).status(204).end();
    },
    async changePassword(req, res) {
      await authService.changePassword(req.auth.id, req.body);
      res.status(204).end();
    },
  };
}

module.exports = { createAuthController };
