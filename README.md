RailSeat: Train Ticket Booking & Tracking

A MERN application where users search trains, pick a seat on a coach map, book it with guaranteed no double-booking, track bookings by PNR, and cancel (which releases the seat).

Problem it solves: when many people try to book the same seat at the same time, a naive "check, then save" flow lets two of them succeed. RailSeat locks a seat with a single atomic database operation, so exactly one booking wins and everyone else gets a clear 409 Conflict.

Features
JWT authentication (register, login, session restored on refresh)
Train listing with from/to filter and a per-coach seat map
Atomic seat booking: concurrent requests for one seat produce exactly one booking, the rest get 409
Public PNR lookup (no login, no user data exposed)
Cancellation with ownership check and conditional seat release
Paginated "My bookings"
Zod request validation and a central error handler
Rate limiting on login/register (10 attempts per 15 minutes per IP)
Tech stack

MongoDB + Mongoose, Express, React 18 (Vite), Node.js, JWT, bcryptjs, zod, axios, react-router, express-rate-limit, Jest + Supertest.

Architecture
React (Vite)  --JSON/HTTPS-->  Express API  --Mongoose-->  MongoDB
Pages / AuthContext            routes -> controllers -> services -> models
                               middleware: auth (JWT), validate (zod), rateLimit, errorHandler
Collections: users, trains, seats, bookings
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
Key design decisions
Atomic seat lock. Seat.findOneAndUpdate({ _id, trainId, status: 'available' }, { $set: { status: 'booked', bookingId } }). The availability check and the write are one operation in MongoDB, so only one concurrent request can match. A read-then-write would let two requests pass the check. See backend/src/services/booking.service.js.
One document per seat. The lock lives on the seat, which is the contended resource. Single-document atomicity is enough, so no transactions or replica set are needed.
Compensation on failure. If the booking record fails to save after the seat is locked, the seat is released again.
Conditional release on cancel. The seat is freed only if its bookingId still equals the cancelled booking. The booking status flip is also atomic (status: 'confirmed' in the filter), so double-cancel races are safe.
PNR is TR-<year>-<6 digits> with a unique index. On a duplicate-key collision, booking retries with a new PNR.
Public PNR lookup returns booking, train and seat details but never the user id.
Trains are seeded, not admin-managed, to keep scope on booking correctness.
Rate limiting applies only to POST /api/auth/login and POST /api/auth/register, using a createAuthLimiter factory. The max is configurable through AUTH_RATE_LIMIT_MAX (default 10) so tests can raise it. trust proxy is set to 1 so limits are per real client IP behind Render's proxy.
API
Method	Endpoint	Auth	Purpose
POST	/api/auth/register	No (rate limited)	Create user, return JWT
POST	/api/auth/login	No (rate limited)	Log in, return JWT
GET	/api/auth/me	Yes	Current user
GET	/api/trains?from=&to=	No	List trains
GET	/api/trains/:id	No	Train detail
GET	/api/trains/:id/seats	No	Seat map grouped by coach
POST	/api/bookings	Yes	Book a seat (atomic)
GET	/api/bookings/my?page=&limit=	Yes	My bookings, paginated
GET	/api/bookings/pnr/:pnr	No	Track by PNR
PATCH	/api/bookings/:id/cancel	Yes	Cancel booking

Errors always use the shape { "message": "..." } (validation errors add a details array). Status codes used: 400 validation, 401 unauthenticated, 403 not the owner, 404 not found, 409 seat already booked, 429 too many auth attempts.

Installation & run

Requires Node 18+ and a MongoDB (Atlas or local).

bash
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

On Windows PowerShell use copy .env.example .env instead of cp.

Environment variables (backend)
Name	Purpose
MONGO_URI	MongoDB connection string
JWT_SECRET	Secret used to sign tokens
CLIENT_ORIGIN	Allowed frontend origin(s), comma separated
AUTH_RATE_LIMIT_MAX	Optional. Max login/register requests per 15 minutes per IP (default 10)
Deploy
Backend (Render): root backend, build npm install, start npm start. Env: MONGO_URI, JWT_SECRET, CLIENT_ORIGIN=<your vercel url>. Run npm run seed once locally against the Atlas URI.
Frontend (Vercel): root frontend, env VITE_API_URL=<render url>/api. vercel.json handles SPA routing.
Testing
bash
cd backend
npm test                                   # uses mongodb-memory-server
# or against your own MongoDB:
MONGO_URI_TEST=mongodb://127.0.0.1:27017/trainbooking_test npm test

17 tests, all passing, in two files:

tests/booking.test.js (16): register/login/validation/401, train filter and seat map, book, double-book (409), malformed ids (400), 20 parallel service calls and 10 parallel HTTP requests for one seat (exactly 1 succeeds), cancel releases seat, cancel by non-owner (403), double cancel (400), stale-cancel safety, public PNR lookup, pagination.
tests/rateLimit.test.js (1): a limiter with max 3 allows three requests and returns 429 with a { message } body on the fourth.

The existing tests set AUTH_RATE_LIMIT_MAX=1000 before the app loads so they are not throttled.

Rate limiting was also checked against the running server: 12 wrong-password logins in a row returned ten 401 responses followed by 429.

Manual UI flow tested: register, login, refresh stays logged in, search, pick seat, book, PNR page, track, my bookings, cancel, seat available again, logout.

Known limitations
No payments, waitlist/RAC, or live train location
One seat per booking
Trains are seeded (no admin UI)
Seat map does not auto-refresh; it refreshes on a booking conflict
Rate limiter keeps its counters in memory: they reset on restart and are not shared across multiple server instances (a shared store such as Redis would be needed at scale)
- Cancel is still two writes (booking status, then seat release) without a transaction. A failed release now returns an error, and retrying the cancel frees the stranded seat, but a transaction (needs a replica set) would make it fully atomic
JWT stored in localStorage (simple, but exposed to XSS)
npm audit reports issues in transitive dependencies; I did not force-upgrade them to avoid breaking changes
## Screenshots

| Screen | Screenshot |
|---|---|
| Trains list | ![Train list](docs/screenshots/01-trains.png) |
| Seat map with a seat selected | ![Seat map](docs/screenshots/02-seat-map.png) |
| Booking success with PNR | ![Booking success](docs/screenshots/03-booking-success.png) |
| My bookings | ![My bookings](docs/screenshots/04-my-bookings.png) |
| PNR tracking result | ![PNR tracking result](docs/screenshots/05-track-pnr.png) |
| Login | ![Login](docs/screenshots/06-login.png) |

**Two users, same seat:** user A (left) books A-2; user B (right) gets a clear conflict message and a refreshed seat map.

![Seat conflict](docs/screenshots/08-seat-conflict.png)
Demo
- Live frontend: https://railseat-gamma.vercel.app
- Live API: https://railseat-api-3sz6.onrender.com/api/trains
- Test account: demo@railseat.com / Demo@1234
- Note: the API runs on a free tier, so the first request after inactivity can take up to a minute.

I used the Code0 VS Code extension (OpenRouter, free auto model) in "asks first" mode, so it could plan and explain but could not change code until I approved a plan. Every edit was reviewed through git diff, and every change was checked with npm test and by trying it myself. Free models were slow and hit OpenRouter's daily request limit once, so I finished part of one task by hand.

Activity 1: Reviewing the booking service for race conditions
What I asked: Review backend/src/services/booking.service.js for race conditions, error-handling gaps and edge cases in bookSeat and cancelBooking, without changing anything.
How it helped: Code0 read the service and the Seat and Booking models and returned 8 possible issues with severities. It made me re-trace the failure paths of the cancel flow.
What I verified independently: I checked each point against the code and tests. Most were wrong or already handled. For example, malformed ids already return 400 (zod regex on POST /bookings, Mongoose CastError mapped to 400 by the error handler, and a test for it). The claim that the compensation could miss a changed seat does not hold, because the seat is already locked and the booking does not exist yet, so nothing else can touch it. The PNR retry and "re-booked seat released silently" points were not bugs either (the second is covered by an existing test).
Outcome: One finding was real: cancel is two writes without a transaction, so a failure between them can leave a seat stuck (listed under Known limitations). I rejected the rest.
Prompt Result
Activity 2: Rate limiting on the auth routes
What I asked: Plan and implement rate limiting on login and register with express-rate-limit, correct trust proxy for Render, a 429 { message } response, and a test, without breaking the existing tests.
How it helped: Code0 produced a plan, split it into tasks, and wrote the createAuthLimiter middleware, the route and app changes, and a Jest test.
What I verified independently: The first plan disabled the limiter when NODE_ENV === 'test' and also asked for a test expecting 429, which contradict each other. I corrected it to use a configurable max (AUTH_RATE_LIMIT_MAX). When the plan's own npm test check ran, 8 existing tests failed because they were throttled. Code0 had hit the free daily limit before it could set the environment variable, so I added that one line in booking.test.js myself (before the app is required). I also fixed a deprecated-import warning from express-rate-limit, confirmed 17 passing tests, and ran 12 failing logins against the live server: ten 401 then 429.
Outcome: Login and register are limited to 10 requests per 15 minutes per IP; the rest of the API is unaffected.
Plan Live check
### Activity 3: Self-healing cancel for stranded seats
- **What I asked:** Make `cancelBooking` self-healing so that retrying a cancel frees a seat stranded by a failed release, keep the 400 response the same, and add tests.
- **How it helped:** Code0 read the service, the tests and the controller, wrote a plan, and implemented a `releaseSeat` helper and two tests.
- **What I verified independently:** The first plan released the seat before the status check, which would have freed the seat of a confirmed booking, and it said to swallow errors, which would hide a failed release. I corrected both before approving. In the diff I checked that the 403 ownership check still runs first, the release is conditional on `bookingId`, and the 400 message is unchanged. Its tests used `booking._id`, which is undefined in the API response (the id is `booking.id`), so I fixed that and removed unused variables. I then confirmed 19 passing tests.
- **Outcome:** A retried cancel now frees a stranded seat, and a seat that was re-booked by someone else is never freed.
- ![Plan](docs/code0/activity3-plan.png)
- ![Test result](docs/code0/activity3-test.png)
Activity 4 (optional):
What I asked:
How it helped:
What I verified independently:
Outcome: