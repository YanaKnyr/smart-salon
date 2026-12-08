const { Router, json } = require('express');
const multer = require('multer');
const { z } = require('zod');
const { createRequireAuth, requireRole } = require('../../middleware/auth');
const { validateBody, validateParams } = require('../../middleware/validate');
const { params } = require('../appointments/appointments.schemas');
const { invalidPhoto, maxPhotoBytes } = require('./photoFiles');
const { createPortfolioController } = require('./portfolio.controller');
const { photoLimit } = require('./portfolio.service');

const upload = multer({ limits: { fileSize: maxPhotoBytes + 1, files: 1, fields: 0 } }).single(
  'photo',
);
function parsePhoto(req, res, next) {
  upload(req, res, (error) => next(error ? invalidPhoto() : undefined));
}

function createPortfolioRouter({ authService, tokens, portfolioService }) {
  const router = Router();
  const master = [createRequireAuth({ authService, tokens })(), requireRole('master')];
  const parse = json({ limit: '16kb' });
  const controller = createPortfolioController(portfolioService);
  const bio = z.strictObject({ bio: z.string().trim().max(2000).nullable() });
  const order = z.strictObject({
    photoIds: z
      .array(params.shape.id)
      .max(photoLimit)
      .refine((ids) => new Set(ids).size === ids.length),
  });
  router.get('/me/portfolio', master, controller.profile);
  router.patch('/me', master, parse, validateBody(bio), controller.bio);
  router.post('/me/portfolio', master, parsePhoto, controller.add);
  router.patch('/me/portfolio/order', master, parse, validateBody(order), controller.reorder);
  router.delete('/me/portfolio/:id', master, validateParams(params), controller.remove);
  return router;
}

module.exports = { createPortfolioRouter };
