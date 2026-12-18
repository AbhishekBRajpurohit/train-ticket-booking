const router = require('express').Router();
const { z } = require('zod');
const validate = require('../middleware/validate');
const auth = require('../middleware/auth');
const c = require('../controllers/booking.controller');

const objectId = z.string().regex(/^[a-f\d]{24}$/i, 'Invalid id');
const createSchema = z.object({ trainId: objectId, seatId: objectId });
const pageSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(10),
}).passthrough();

// Order matters: static paths (/my, /pnr/:pnr) must come before /:id routes.
router.post('/', auth, validate(createSchema), c.create);
router.get('/my', auth, validate(pageSchema, 'query'), c.mine);
router.get('/pnr/:pnr', c.track);
router.patch('/:id/cancel', auth, c.cancel);

module.exports = router;
