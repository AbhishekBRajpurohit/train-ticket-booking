# RailSeat: Train Ticket Booking & Tracking

A MERN application where users search trains, pick a seat on a coach map, book it with **guaranteed no double-booking**, track bookings by PNR, and cancel (which releases the seat).

## Features
- JWT authentication (register, login, session restored on refresh)
- Train listing with from/to filter and a per-coach seat map
- **Atomic seat booking**: concurrent requests for one seat produce exactly one booking, the rest get `409`
- Public PNR lookup (no login, no user data exposed)
- Cancellation with ownership check and conditional seat release
- Paginated "My bookings"
- Zod request validation and a central error handler

## Tech stack
MongoDB + Mongoose, Express, React 18 (Vite), Node.js, JWT, bcryptjs, zod, axios, react-router, Jest + Supertest.

## Architecture
```
React (Vite)  --JSON/HTTPS-->  Express API  --Mongoose-->  MongoDB
Pages / AuthContext            routes -> controllers -> services -> models
                               middleware: auth (JWT), validate (zod), errorHandler
Collections: users, trains, seats, bookings
```

## Key design decisions
1. **Atomic seat lock.** `Seat.findOneAndUpdate({ _id, trainId, status: 'available' }, { $set: { status: 'booked', bookingId } })`. The availability check and the write are one operation in MongoDB, so only one concurrent request can match. A read-then-write would let two requests pass the check. See `backend/src/services/booking.service.js`.
2. **One document per seat.** The lock lives on the seat, which is the contended resource. Single-document atomicity is enough, so no transactions or replica set are needed.
3. **Compensation on failure.** If the booking record fails to save after the seat is locked, the seat is released again.
4. **Conditional release on cancel.** The seat is freed only if its `bookingId` still equals the cancelled booking. The booking status flip is also atomic (`status: 'confirmed'` in the filter), so double-cancel races are safe.
5. **PNR** is `TR-<year>-<6 digits>` with a unique index. On a duplicate-key collision, booking retries with a new PNR.
6. **Public PNR lookup** returns booking, train and seat details but never the user id.
7. **Trains are seeded**, not admin-managed, to keep scope on booking correctness.

## API
| Method | Endpoint | Auth | Purpose |
|---|---|---|---|
| POST | /api/auth/register | No | Create user, return JWT |
| POST | /api/auth/login | No | Log in, return JWT |
| GET | /api/auth/me | Yes | Current user |
| GET | /api/trains?from=&to= | No | List trains |
| GET | /api/trains/:id | No | Train detail |
| GET | /api/trains/:id/seats | No | Seat map grouped by coach |
| POST | /api/bookings | Yes | Book a seat (atomic) |
| GET | /api/bookings/my?page=&limit= | Yes | My bookings, paginated |
| GET | /api/bookings/pnr/:pnr | No | Track by PNR |
| PATCH | /api/bookings/:id/cancel | Yes | Cancel booking |

## Installation & run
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

### Deploy
- **Backend (Render):** root `backend`, build `npm install`, start `npm start`. Env: `MONGO_URI`, `JWT_SECRET`, `CLIENT_ORIGIN=<your vercel url>`. Run `npm run seed` once locally against the Atlas URI.
- **Frontend (Vercel):** root `frontend`, env `VITE_API_URL=<render url>/api`. `vercel.json` handles SPA routing.

## Testing
```bash
cd backend
npm test                                   # uses mongodb-memory-server
# or against your own MongoDB:
MONGO_URI_TEST=mongodb://127.0.0.1:27017/trainbooking_test npm test
```
16 tests in `backend/tests/booking.test.js`: register/login/validation/401, train filter and seat map, book, double-book (409), malformed ids (400), **20 parallel service calls and 10 parallel HTTP requests for one seat (exactly 1 succeeds)**, cancel releases seat, cancel by non-owner (403), double cancel (400), stale-cancel safety, public PNR lookup, pagination.

Manual UI flow tested: register, login, refresh stays logged in, search, pick seat, book, PNR page, track, my bookings, cancel, seat available again, logout.

## Known limitations
- No payments, waitlist/RAC, or live train location
- One seat per booking
- Trains are seeded (no admin UI)
- Seat map does not auto-refresh; it refreshes on a booking conflict
- No rate limiting on auth routes
- JWT stored in localStorage (simple, but exposed to XSS)

## Screenshots
_Add: trains list, seat map, booking success, my bookings, track PNR._

## Demo
- Live frontend: _url_
- Live API: _url_
- Test account: _email / password_

## Code0 usage experience
_Fill this in honestly from your own use of the Code0 extension. Write 3 to 5 real activities, each with:_

### Activity 1: _what you asked Code0 to do_
- **How it helped:**
- **What I verified independently:** (e.g. read the diff, ran the concurrency test, checked the filter)
- **Outcome:**

### Activity 2:
### Activity 3:
