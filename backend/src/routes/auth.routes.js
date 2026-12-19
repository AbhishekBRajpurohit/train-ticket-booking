const router = require('express').Router();
const { z } = require('zod');
const validate = require('../middleware/validate');
const auth = require('../middleware/auth');
const c = require('../controllers/auth.controller');
const createAuthLimiter = require('../middleware/rateLimit');

const registerSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters'),
  email: z.string().trim().email('Enter a valid email'),
  password: z.string().min(8, 'Password must be at least 8 characters'),
});
const loginSchema = z.object({
  email: z.string().trim().email('Enter a valid email'),
  password: z.string().min(1, 'Password is required'),
});

router.post('/register', createAuthLimiter(), validate(registerSchema), c.register);
router.post('/login', createAuthLimiter(), validate(loginSchema), c.login);
router.get('/me', auth, c.me);

module.exports = router;
