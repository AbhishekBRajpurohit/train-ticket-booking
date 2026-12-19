const request = require('supertest');
const express = require('express');
const createAuthLimiter = require('../src/middleware/rateLimit');

describe('rate limit middleware', () => {
  const app = express();

  app.post(
    '/limited',
    createAuthLimiter({ max: 3 }),
    (_req, res) => res.status(200).json({ ok: true })
  );

  it('allows the first 3 requests and blocks the 4th with 429 and { message } body', async () => {
    const responses = [];
    for (let i = 0; i < 4; i += 1) {
      responses.push(await request(app).post('/limited').send({}));
    }
    responses.slice(0, 3).forEach((r) => expect(r.status).toBe(200));
    const blocked = responses[3];
    expect(blocked.status).toBe(429);
    expect(blocked.body).toEqual({ message: 'Too many attempts, please try again later.' });
  });
});
