# RailSeat: Train Ticket Booking & Tracking

A MERN application where users search trains, pick a seat on a coach map, book it with **guaranteed no double-booking**, track bookings by PNR, and cancel (which releases the seat).

**Problem it solves:** when many people try to book the same seat at the same time, a naive "check, then save" flow lets two of them succeed. RailSeat locks a seat with a single atomic database operation, so exactly one booking wins and everyone else gets a clear `409 Conflict`.

**Two users, same seat:** user A (left) books seat A-2; user B (right) gets a conflict message and a refreshed seat map.

![Seat conflict](docs/screenshots/08-seat-conflict.png)

## Live demo
| | |
|---|---|
| Frontend | https://railseat-gamma.vercel.app |
| API | https://railseat-api-3sz6.onrender.com/api/trains |
| Test account | `demo@railseat.com` / `Demo@1234` |

- The API runs on a free tier, so the first request after inactivity can take up to a minute.
- Login and register are rate limited (10 attempts per 15 minutes per IP). If you see "Too many attempts", wait a few minutes.
- Seeded routes to try: Mumbai→Delhi, Mumbai→Ahmedabad, Delhi→Bhopal, Bengaluru→Delhi, Bengaluru→Chennai, Delhi→Kolkata

## Code0 at a glance
I used the **Code0** VS Code extension in "asks first" mode and documented 4 development activities (full details in [section 6](#6-code0-usage-experience)):

| # | Activity | What I verified myself |
|---|---|---|
| 1 | Review of the booking service | Checked all 8 findings against the code and tests; rejected 7 as wrong or already handled |
| 2 | Rate limiting on login/register | Caught a contradictory plan; fixed the existing tests it throttled |
| 3 | Self-healing cancel for stranded seats | Corrected an unsafe plan (early release, swallowed errors); fixed bugs in its tests |
| 4 | JWT middleware tests | Broke `jwt.verify` on purpose to prove the new tests fail |

**Jump to:** [Features](#1-project-description-and-features) · [Tech & architecture](#2-technologies-and-architecture) · [Run locally](#3-installation-and-execution) · [Screenshots](#4-screenshots) · [Testing & limitations](#5-testing-and-known-limitations) · [Code0 usage](#6-code0-usage-experience) · [Future improvements](#7-future-improvements)

---

## 1. Project description and features
- **JWT authentication:** register, login, and the session is restored on refresh
- **Train search:** list with from/to filter and a per-coach seat map
- **Atomic seat booking:** concurrent requests for one seat produce exactly one booking, the rest get `409`
- **PNR tracking:** public lookup without login, and no user data is exposed
- **Cancellation:** ownership check, conditional seat release, and a self-healing retry
- **My bookings:** paginated and scoped to the logged-in user
- **Validation and errors:** zod request validation and a central error handler
- **Rate limiting** on login/register (10 attempts per 15 minutes per IP)

## 2. Technologies and architecture
**Stack:** MongoDB + Mongoose, Express, React 18 (Vite), Node.js, JWT, bcryptjs, zod, axios, react-router, express-rate-limit, Jest + Supertest. Deployed on MongoDB Atlas, Render (API) and Vercel (frontend).

```
React (Vite)  --JSON/HTTPS-->  Express API  --Mongoose-->  MongoDB
Pages / AuthContext            routes -> controllers -> services -> models
                               middleware: auth (JWT), validate (zod), rateLimit, errorHandler
Collections: users, trains, seats, bookings
```

<details>
<summary>Project structure (click to expand)</summary>

```
backend/
  server.js
  src/
    app.js                 Express app, middleware, route mounting
    routes/                auth, trains, bookings
    controllers/           thin HTTP layer
    services/              booking.service.js (atomic booking and cancel logic)
    middleware/            auth, validate, rateLimit, errorHandler
    models/                User, Train, Seat, Booking
    scripts/seed.js        creates trains and seats
  tests/                   booking.test.js, rateLimit.test.js
frontend/
  src/
    api/client.js          axios instance
    context/AuthContext    login state, token handling
    pages/                 Trains, SeatMap, BookingSuccess, MyBookings, TrackPNR, Login, Register
    components/            Navbar, SeatGrid, TrainCard, TicketCard, ProtectedRoute
```

</details>

### Key design decisions
1. **Atomic seat lock.** `Seat.findOneAndUpdate({ _id, trainId, status: 'available' }, { $set: { status: 'booked', bookingId } })`. The availability check and the write are one operation in MongoDB, so only one concurrent request can match. A read-then-write would let two requests pass the check. See `backend/src/services/booking.service.js`.
2. **One document per seat.** The lock lives on the seat, which is the contended resource. Single-document atomicity is enough, so no transactions or replica set are needed.
3. **Compensation on failure.** If the booking record fails to save after the seat is locked, the seat is released again.
4. **Conditional release on cancel.** The seat is freed only if its `bookingId` still equals the cancelled booking. The booking status flip is also atomic (`status: 'confirmed'` in the filter), so double-cancel races are safe.
5. **Self-healing cancel.** If a cancel flips the booking status but the seat release then fails, retrying the cancel still runs the (conditional) release before returning `400 already cancelled`, so a stranded seat is freed.
6. **PNR** is `TR-<year>-<6 digits>` with a unique index. On a duplicate-key collision, booking retries with a new PNR.
7. **Public PNR lookup** returns booking, train and seat details but never the user id.
8. **Trains are seeded**, not admin-managed, to keep the scope on booking correctness.
9. **Rate limiting** applies only to `POST /api/auth/login` and `POST /api/auth/register`, using a `createAuthLimiter` factory. The max is configurable through `AUTH_RATE_LIMIT_MAX` (default 10) so tests can raise it. `trust proxy` is set to 1 so limits are per real client IP behind Render's proxy.

<details>
<summary>API endpoints and status codes (click to expand)</summary>

| Method | Endpoint | Auth | Purpose |
|---|---|---|---|
| POST | /api/auth/register | No (rate limited) | Create user, return JWT |
| POST | /api/auth/login | No (rate limited) | Log in, return JWT |
| GET | /api/auth/me | Yes | Current user |
| GET | /api/trains?from=&to= | No | List trains |
| GET | /api/trains/:id | No | Train detail |
| GET | /api/trains/:id/seats | No | Seat map grouped by coach |
| POST | /api/bookings | Yes | Book a seat (atomic) |
| GET | /api/bookings/my?page=&limit= | Yes | My bookings, paginated |
| GET | /api/bookings/pnr/:pnr | No | Track by PNR |
| PATCH | /api/bookings/:id/cancel | Yes | Cancel booking |

Errors always use the shape `{ "message": "..." }` (validation errors add a `details` array). Status codes used: 400 validation, 401 unauthenticated, 403 not the owner, 404 not found, 409 seat already booked, 429 too many auth attempts.

</details>

## 3. Installation and execution
Requires Node 18+ and a MongoDB (Atlas or local).

```bash
# Backend
cd backend
npm install
cp .env.example .env      # fill MONGO_URI and JWT_SECRET
npm run seed              # creates 6 trains + seats (also clears bookings)
npm run dev               # http://localhost:5000

# Frontend (new terminal)
cd frontend
npm install
cp .env.example .env      # VITE_API_URL=http://localhost:5000/api
npm run dev               # http://localhost:5173
```
On Windows PowerShell use `copy .env.example .env` instead of `cp`.

<details>
<summary>Environment variables and deployment (click to expand)</summary>

**Environment variables (backend)**
| Name | Purpose |
|---|---|
| MONGO_URI | MongoDB connection string |
| JWT_SECRET | Secret used to sign tokens |
| JWT_EXPIRES_IN | Token lifetime (default 7d) |
| CLIENT_ORIGIN | Allowed frontend origin(s), comma separated |
| AUTH_RATE_LIMIT_MAX | Optional. Max login/register requests per 15 minutes per IP (default 10) |

**Deployment**
- **Backend (Render):** root `backend`, build `npm install`, start `npm start`. Env: `MONGO_URI`, `JWT_SECRET`, `JWT_EXPIRES_IN`, `CLIENT_ORIGIN=<your vercel url>`. Run `npm run seed` once locally against the Atlas URI. Atlas Network Access must allow the host.
- **Frontend (Vercel):** root `frontend`, env `VITE_API_URL=<render url>/api`. `vercel.json` handles SPA routing.

</details>

## 4. Screenshots
| Screen | Screenshot |
|---|---|
| Trains list | ![Train list](docs/screenshots/01-trains.png) |
| Seat map with a seat selected | ![Seat map](docs/screenshots/02-seat-map.png) |
| Booking success with PNR | ![Booking success](docs/screenshots/03-booking-success.png) |
| My bookings | ![My bookings](docs/screenshots/04-my-bookings.png) |
| PNR tracking result | ![PNR tracking result](docs/screenshots/05-track-pnr.png) |
| Login | ![Login](docs/screenshots/06-login.png) |

A live demo is available at the link above, so a video was not needed.

## 5. Testing and known limitations
```bash
cd backend
npm test                                   # uses mongodb-memory-server, no setup needed
# or against your own MongoDB:
MONGO_URI_TEST=mongodb://127.0.0.1:27017/trainbooking_test npm test
```
**23 tests, all passing**, in two files:
- `tests/booking.test.js` (22): register/login/validation, JWT middleware (missing token, garbage token, wrong scheme, expired token, token signed with another secret), train filter and seat map, book, double-book (409), malformed ids (400), **20 parallel service calls and 10 parallel HTTP requests for one seat (exactly 1 succeeds)**, cancel releases seat, cancel by non-owner (403), double cancel (400), stale-cancel safety, stranded-seat healing on a retried cancel, re-booked seat not freed on a retried cancel, public PNR lookup, pagination.
- `tests/rateLimit.test.js` (1): a limiter with max 3 allows three requests and returns `429` with a `{ message }` body on the fourth.

The existing tests set `AUTH_RATE_LIMIT_MAX=1000` before the app loads so they are not throttled. Rate limiting was also checked against the running server: 12 wrong-password logins in a row returned ten `401` responses followed by `429`. The live deployment was tested end to end: register, login, search, pick a seat, book, PNR page, track, my bookings, cancel, and a two-user conflict on the same seat.

### Bugs found and fixed
- **Mobile seat map:** the first seat after the aisle rendered narrow because the aisle was a margin inside a fixed-width grid cell. The aisle is now its own grid column.
- **Mobile search form:** the "To" input overflowed the screen. Inputs now fit their labels.
- **Rate limiter vs existing tests:** adding the limiter made 8 existing tests fail with `429`. The tests now set `AUTH_RATE_LIMIT_MAX` before the app loads.
- **Stranded seat on cancel:** a failed seat release could leave a cancelled booking with a seat that stayed booked forever. A retried cancel now frees it (Activity 3).

### Known limitations
- No payments, waitlist/RAC, or live train location
- One seat per booking
- Trains are seeded (no admin UI)
- No password reset or email verification (the app sends no emails)
- Seat map does not auto-refresh; it refreshes on a booking conflict
- Rate limiter keeps its counters in memory: they reset on restart and are not shared across multiple server instances (a shared store such as Redis would be needed at scale)
- Cancel is still two writes (booking status, then seat release) without a transaction. A failed release now returns an error and retrying the cancel frees the stranded seat, but a transaction (needs a replica set) would make it fully atomic
- JWT stored in localStorage (simple, but exposed to XSS)
- `npm audit` reports issues in transitive dependencies; I did not force-upgrade them to avoid breaking changes

## 6. Code0 usage experience
I used the **Code0** VS Code extension (OpenRouter, free auto model) in "asks first" mode, so it could plan and explain but could not change code until I approved a plan, and it had to ask before running any command outside the approved plan. I reviewed every change with `git diff` and checked it with `npm test` and by trying it myself. The free model was slow, and OpenRouter's free daily request limit interrupted Code0 during Activity 2 (I finished one line by hand) and warned again during Activity 4 (I stopped it once its task was done).

### Activity 1: Reviewing the booking service for race conditions
- **What I asked:** Review `backend/src/services/booking.service.js` for race conditions, error-handling gaps and edge cases in `bookSeat` and `cancelBooking`, without changing anything.
- **How it helped:** Code0 read the service and the `Seat` and `Booking` models and returned 8 possible issues with severities. It made me re-trace the failure paths of the cancel flow.
- **What I verified independently:** I checked each point against the code and tests. Most were wrong or already handled. For example, malformed ids already return 400 (zod regex on `POST /bookings`, Mongoose `CastError` mapped to 400 by the error handler, and a test for it). The claim that the compensation could miss a changed seat does not hold, because the seat is already locked and the booking does not exist yet, so nothing else can touch it. The PNR retry and "re-booked seat released silently" points were not bugs either (the second is covered by an existing test).
- **Outcome:** One finding was real: cancel is two writes without a transaction, so a failure between them can strand a seat. This led to Activity 3. I rejected the rest.

![Code0 review prompt](docs/code0/activity1-prompt.png)

![Code0 review result](docs/code0/activity1-result.png)

### Activity 2: Rate limiting on the auth routes
- **What I asked:** Plan and implement rate limiting on login and register with `express-rate-limit`, correct `trust proxy` for Render, a 429 `{ message }` response, and a test, without breaking the existing tests.
- **How it helped:** Code0 produced a plan, split it into tasks, and wrote the `createAuthLimiter` middleware, the route and app changes, and a Jest test.
- **What I verified independently:** The first plan disabled the limiter when `NODE_ENV === 'test'` and also asked for a test expecting 429, which contradict each other. I corrected it to use a configurable max (`AUTH_RATE_LIMIT_MAX`). When the plan's own `npm test` check ran, 8 existing tests failed because they were throttled. Code0 had hit the free daily limit before it could set the environment variable, so I added that one line in `booking.test.js` myself (before the app is required). I also fixed a deprecated-import warning from `express-rate-limit`, confirmed 17 passing tests at that point, and ran 12 failing logins against the live server: ten `401` then `429`.
- **Outcome:** Login and register are limited to 10 requests per 15 minutes per IP; the rest of the API is unaffected.

![Plan](docs/code0/activity2-plan.png)

![Live check](docs/code0/activity2-test.png)

### Activity 3: Self-healing cancel for stranded seats
- **What I asked:** Make `cancelBooking` self-healing so that retrying a cancel frees a seat stranded by a failed release, keep the 400 response unchanged, and add tests.
- **How it helped:** Code0 read the service, the tests and the controller, wrote a plan, and implemented a `releaseSeat` helper, the new cancel branches and two tests.
- **What I verified independently:** The first plan released the seat before the status check, which would have freed the seat of a confirmed booking, and it said to swallow errors in the helper, which would hide a failed release and stop a retry from ever happening. I corrected both before approving. In the diff I checked that the 403 ownership check still runs first, the release is conditional on `bookingId`, the helper has no try/catch, and the 400 message is unchanged. I also checked its tests against the API: they used `booking._id`, which does not exist in the API response (the id is `booking.id`), so I fixed that and removed unused variables. I then confirmed all tests passed.
- **Outcome:** A retried cancel now frees a stranded seat, and a seat that was re-booked by someone else is never freed.

![Plan](docs/code0/activity3-plan.png)

![Tests](docs/code0/activity3-test.png)

### Activity 4: Tests for the JWT auth middleware
- **What I asked:** Add tests for `backend/src/middleware/auth.js` covering a garbage token, a wrong scheme, an expired token and a token signed with another secret, editing only the test file.
- **How it helped:** Code0 wrote a plan and four tests that assert both the status code and the message. Its safety prompt also stopped it from running a command that was not in the approved plan until I allowed it.
- **What I verified independently:** In the diff I found that its first draft signed the expired and wrong-secret tokens with the JWT string as the user id instead of a real user id, which would test the wrong thing; its own re-check fixed that and I confirmed the fix. I read all four tests and confirmed they assert status and message. To check the tests really catch a broken middleware, I temporarily replaced `jwt.verify` with `jwt.decode`: the expired-token and wrong-secret tests failed (2 failed, 21 passed), and I restored the file with `git checkout` and confirmed 23 passing tests. I stopped Code0 after its task was done, because its extra self-checking had used 25 requests in one turn.
- **Outcome:** The auth middleware now has tests for malformed, wrongly-schemed, expired and wrongly-signed tokens.

![Plan](docs/code0/activity4-plan.png)

![Sabotage check: 2 tests fail when verification is removed](docs/code0/activity4-sabotage.png)

![All tests passing](docs/code0/activity4-test.png)

## 7. Future improvements
- Auto-refresh the seat map (polling or WebSockets) so users see taken seats without a conflict
- Multi-seat bookings and seat holds with a timeout
- Password reset and email verification
- Wrap cancel in a transaction (replica set) and move rate-limit counters to Redis
- Move the JWT to an httpOnly cookie

---
**Author:** Abhishek Rajpurohit · [GitHub](https://github.com/AbhishekBRajpurohit)