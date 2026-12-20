const request = require('supertest');
const mongoose = require('mongoose');
const jwt = require('jsonwebtoken');

process.env.JWT_SECRET = 'test-secret';
process.env.AUTH_RATE_LIMIT_MAX = '1000';
const app = require('../src/app');
const Train = require('../src/models/Train');
const Seat = require('../src/models/Seat');
const Booking = require('../src/models/Booking');
const User = require('../src/models/User');
const { bookSeat } = require('../src/services/booking.service');

let mongod;
let train;
let seats;

async function registerUser(email) {
  const res = await request(app)
    .post('/api/auth/register')
    .send({ name: 'Test User', email, password: 'Test@1234' });
  return { token: res.body.token, id: res.body.user.id };
}
const authed = (token) => ({ Authorization: `Bearer ${token}` });

beforeAll(async () => {
  // Use a real MongoDB if MONGO_URI_TEST is set; otherwise start an in-memory one.
  let uri = process.env.MONGO_URI_TEST;
  if (!uri) {
    const { MongoMemoryServer } = require('mongodb-memory-server');
    mongod = await MongoMemoryServer.create();
    uri = mongod.getUri('trainbooking_test');
  }
  await mongoose.connect(uri);
  await mongoose.connection.dropDatabase();
  await Promise.all([Train.init(), Seat.init(), Booking.init(), User.init()]);
});

beforeEach(async () => {
  await Promise.all([Train.deleteMany({}), Seat.deleteMany({}), Booking.deleteMany({}), User.deleteMany({})]);
  train = await Train.create({
    trainNumber: 'T1', name: 'Test Express', from: 'Mumbai', to: 'Delhi',
    departureTime: '10:00', coaches: ['A'], rows: 2, cols: 2,
  });
  seats = await Seat.insertMany(
    [1, 2, 3, 4].map((n) => ({ trainId: train._id, coach: 'A', seatNumber: `A-${n}` }))
  );
});

afterAll(async () => {
  await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
  if (mongod) await mongod.stop();
});

describe('auth', () => {
  it('registers a new user (201) and rejects duplicate email (400)', async () => {
    const body = { name: 'Abhi', email: 'dup@example.com', password: 'Test@1234' };
    expect((await request(app).post('/api/auth/register').send(body)).status).toBe(201);
    expect((await request(app).post('/api/auth/register').send(body)).status).toBe(400);
  });
  it('rejects invalid input with field details (400)', async () => {
    const res = await request(app).post('/api/auth/register').send({ name: 'A', email: 'x', password: '1' });
    expect(res.status).toBe(400);
    expect(res.body.details.length).toBeGreaterThanOrEqual(3);
  });
  it('rejects wrong password (401) and returns /me with a valid token', async () => {
    const { token } = await registerUser('me@example.com');
    const bad = await request(app).post('/api/auth/login').send({ email: 'me@example.com', password: 'wrong' });
    expect(bad.status).toBe(401);
    const me = await request(app).get('/api/auth/me').set(authed(token));
    expect(me.status).toBe(200);
    expect(me.body.user.email).toBe('me@example.com');
  });
  it('blocks protected routes without a token (401)', async () => {
    expect((await request(app).get('/api/bookings/my')).status).toBe(401);
  });

  it('garbage token returns 401 with message "Invalid or expired token"', async () => {
    const { token } = await registerUser('test@example.com');
    const res = await request(app).get('/api/bookings/my')
      .set('Authorization', `Bearer not-a-real-token`);
    expect(res.status).toBe(401);
    expect(res.body.message).toBe('Invalid or expired token');
  });

  it('wrong scheme returns 401 with message "Authentication required"', async () => {
    const { token } = await registerUser('test@example.com');
    const res = await request(app).get('/api/bookings/my')
      .set('Authorization', `Basic ${token}`);
    expect(res.status).toBe(401);
    expect(res.body.message).toBe('Authentication required');
  });

  it('expired token returns 401 with message "Invalid or expired token"', async () => {
    const { token } = await registerUser('test@example.com');
    const expiredToken = jwt.sign({ id: token }, 'test-secret', { expiresIn: -10 });
    const res = await request(app).get('/api/bookings/my')
      .set('Authorization', `Bearer ${expiredToken}`);
    expect(res.status).toBe(401);
    expect(res.body.message).toBe('Invalid or expired token');
  });

  it('token signed with different secret returns 401 with message "Invalid or expired token"', async () => {
    const { token } = await registerUser('test@example.com');
    const wrongSecretToken = jwt.sign({ id: token }, 'other-secret');
    const res = await request(app).get('/api/bookings/my')
      .set('Authorization', `Bearer ${wrongSecretToken}`);
    expect(res.status).toBe(401);
    expect(res.body.message).toBe('Invalid or expired token');
  });
});

describe('trains', () => {
  it('lists trains, filters by from/to, and returns a seat map', async () => {
    expect((await request(app).get('/api/trains')).body).toHaveLength(1);
    expect((await request(app).get('/api/trains?from=mumbai&to=DELHI')).body).toHaveLength(1);
    expect((await request(app).get('/api/trains?from=Pune')).body).toHaveLength(0);
    const map = await request(app).get(`/api/trains/${train._id}/seats`);
    expect(map.status).toBe(200);
    expect(map.body.A).toHaveLength(4);
  });
});

describe('booking', () => {
  it('books an available seat -> 201 with PNR', async () => {
    const { token } = await registerUser('a@example.com');
    const res = await request(app).post('/api/bookings').set(authed(token))
      .send({ trainId: train._id, seatId: seats[0]._id });
    expect(res.status).toBe(201);
    expect(res.body.pnr).toMatch(/^TR-\d{4}-\d{6}$/);
    expect((await Seat.findById(seats[0]._id)).status).toBe('booked');
  });

  it('booking the same seat twice -> second is 409', async () => {
    const { token } = await registerUser('a@example.com');
    const body = { trainId: train._id, seatId: seats[0]._id };
    expect((await request(app).post('/api/bookings').set(authed(token)).send(body)).status).toBe(201);
    expect((await request(app).post('/api/bookings').set(authed(token)).send(body)).status).toBe(409);
  });

  it('rejects malformed ids (400)', async () => {
    const { token } = await registerUser('a@example.com');
    const res = await request(app).post('/api/bookings').set(authed(token)).send({ trainId: 'x', seatId: 'y' });
    expect(res.status).toBe(400);
  });

  it('CONCURRENCY: 20 parallel requests for one seat -> exactly 1 success, 19 conflicts', async () => {
    const users = await Promise.all(Array.from({ length: 20 }, (_, i) => registerUser(`u${i}@example.com`)));
    const results = await Promise.allSettled(
      users.map((u) => bookSeat(u.id, train._id, seats[1]._id))
    );
    const ok = results.filter((r) => r.status === 'fulfilled');
    const failed = results.filter((r) => r.status === 'rejected');
    expect(ok).toHaveLength(1);
    expect(failed).toHaveLength(19);
    failed.forEach((f) => expect(f.reason.status).toBe(409));
    expect(await Booking.countDocuments({ seatId: seats[1]._id, status: 'confirmed' })).toBe(1);
  });

  it('CONCURRENCY over HTTP: 10 parallel POSTs for one seat -> one 201, rest 409', async () => {
    const users = await Promise.all(Array.from({ length: 10 }, (_, i) => registerUser(`h${i}@example.com`)));
    const responses = await Promise.all(
      users.map((u) => request(app).post('/api/bookings').set(authed(u.token))
        .send({ trainId: train._id, seatId: seats[2]._id }))
    );
    const codes = responses.map((r) => r.status).sort();
    expect(codes.filter((c) => c === 201)).toHaveLength(1);
    expect(codes.filter((c) => c === 409)).toHaveLength(9);
  });
});

describe('cancel and PNR tracking', () => {
  async function book(token, seat = seats[0]) {
    const res = await request(app).post('/api/bookings').set(authed(token))
      .send({ trainId: train._id, seatId: seat._id });
    return res.body;
  }

  it('cancel releases the seat, and it can be booked again', async () => {
    const a = await registerUser('a@example.com');
    const b = await registerUser('b@example.com');
    const { booking } = await book(a.token);
    const cancel = await request(app).patch(`/api/bookings/${booking.id}/cancel`).set(authed(a.token));
    expect(cancel.status).toBe(200);
    expect(cancel.body.booking.status).toBe('cancelled');
    expect((await Seat.findById(seats[0]._id)).status).toBe('available');
    const rebook = await request(app).post('/api/bookings').set(authed(b.token))
      .send({ trainId: train._id, seatId: seats[0]._id });
    expect(rebook.status).toBe(201);
  });

  it("cancelling someone else's booking -> 403, seat stays booked", async () => {
    const a = await registerUser('a@example.com');
    const b = await registerUser('b@example.com');
    const { booking } = await book(a.token);
    const res = await request(app).patch(`/api/bookings/${booking.id}/cancel`).set(authed(b.token));
    expect(res.status).toBe(403);
    expect((await Seat.findById(seats[0]._id)).status).toBe('booked');
  });

  it('cancelling twice -> 400; unknown booking -> 404', async () => {
    const a = await registerUser('a@example.com');
    const { booking } = await book(a.token);
    await request(app).patch(`/api/bookings/${booking.id}/cancel`).set(authed(a.token));
    expect((await request(app).patch(`/api/bookings/${booking.id}/cancel`).set(authed(a.token))).status).toBe(400);
    const missing = new mongoose.Types.ObjectId();
    expect((await request(app).patch(`/api/bookings/${missing}/cancel`).set(authed(a.token))).status).toBe(404);
  });

  it('stale cancel does not free a seat that was re-booked by someone else', async () => {
    const a = await registerUser('a@example.com');
    const b = await registerUser('b@example.com');
    const { booking } = await book(a.token);
    // Simulate the seat now pointing at a different booking.
    const other = new mongoose.Types.ObjectId();
    await Seat.updateOne({ _id: seats[0]._id }, { bookingId: other });
    await request(app).patch(`/api/bookings/${booking.id}/cancel`).set(authed(a.token));
    const seat = await Seat.findById(seats[0]._id);
    expect(seat.status).toBe('booked');
    expect(seat.bookingId.toString()).toBe(other.toString());
  });

  it('stranded seat is healed after second cancel', async () => {
    const a = await registerUser('a@example.com');
    const { booking } = await book(a.token);
    // Simulate a failed release by cancelling the booking directly;
    // the seat remains booked but the booking status is now cancelled.
    await Booking.updateOne({ _id: booking.id }, { status: 'cancelled', cancelledAt: new Date() });
    const cancel = await request(app)
      .patch(`/api/bookings/${booking.id}/cancel`)
      .set(authed(a.token));
    expect(cancel.status).toBe(400);
    const seat = await Seat.findById(seats[0]._id);
    expect(seat.status).toBe('available');
    expect(seat.bookingId).toBeNull();
  });

  it('a re-booked seat is not freed on cancel', async () => {
    const a = await registerUser('a@example.com');
    const { booking } = await book(a.token);
    // Stranded booking (cancelled directly, seat still booked) whose seat
    // now points at a different booking, so the conditional filter will
    // not match even for the self-healing release.
    await Booking.updateOne({ _id: booking.id }, { status: 'cancelled', cancelledAt: new Date() });
    const otherId = new mongoose.Types.ObjectId();
    await Seat.updateOne({ _id: seats[0]._id }, { bookingId: otherId });
    const cancel = await request(app)
      .patch(`/api/bookings/${booking.id}/cancel`)
      .set(authed(a.token));
    expect(cancel.status).toBe(400);
    const seat = await Seat.findById(seats[0]._id);
    expect(seat.status).toBe('booked');
    expect(seat.bookingId.toString()).toBe(otherId.toString());
  });

  it('PNR lookup is public and hides the user id; unknown PNR -> 404', async () => {
    const a = await registerUser('a@example.com');
    const { pnr } = await book(a.token);
    const res = await request(app).get(`/api/bookings/pnr/${pnr}`);
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('confirmed');
    expect(res.body.seat.seatNumber).toBe('A-1');
    expect(res.body.userId).toBeUndefined();
    expect((await request(app).get('/api/bookings/pnr/TR-2026-000000')).status).toBe(404);
  });

  it('my bookings are paginated and scoped to the user', async () => {
    const a = await registerUser('a@example.com');
    const b = await registerUser('b@example.com');
    for (const s of seats.slice(0, 3)) await book(a.token, s);
    await book(b.token, seats[3]);
    const p1 = await request(app).get('/api/bookings/my?page=1&limit=2').set(authed(a.token));
    expect(p1.body.total).toBe(3);
    expect(p1.body.items).toHaveLength(2);
    expect(p1.body.pages).toBe(2);
    const p2 = await request(app).get('/api/bookings/my?page=2&limit=2').set(authed(a.token));
    expect(p2.body.items).toHaveLength(1);
  });
});
