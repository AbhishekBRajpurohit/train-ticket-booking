const router = require('express').Router();
const { z } = require('zod');
const validate = require('../middleware/validate');
const c = require('../controllers/train.controller');

const querySchema = z.object({
  from: z.string().trim().max(60).optional(),
  to: z.string().trim().max(60).optional(),
}).passthrough();

router.get('/', validate(querySchema, 'query'), c.list);
router.get('/:id', c.get);
router.get('/:id/seats', c.seats);

module.exports = router;
