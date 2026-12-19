const { rateLimit } = require('express-rate-limit');

/**
 * Creates an authentication rate limiter middleware.
 * @param {Object} [options={}] - Configuration options.
 * @param {number} [options.windowMs=15*60*1000] - Time window in milliseconds (default: 15 minutes).
 * @param {number} [options.max=Number(process.env.AUTH_RATE_LIMIT_MAX)||10] - Maximum requests per window.
 * @returns {import('express').RateLimiterHandler} - Express rate limiter middleware.
 */
function createAuthLimiter({ windowMs = 15 * 60 * 1000, max = Number(process.env.AUTH_RATE_LIMIT_MAX) || 10 } = {}) {
  return rateLimit({
    windowMs,
    limit: max,         // express-rate-limit v8 uses `limit` (v7 had `max`)
    standardHeaders: true, // send RateLimit-* headers
    legacyHeaders: false, // disable X-RateLimit-* headers
    handler: (req, res) => {
      res.status(429).json({ message: 'Too many attempts, please try again later.' });
    },
  });
}

module.exports = createAuthLimiter;