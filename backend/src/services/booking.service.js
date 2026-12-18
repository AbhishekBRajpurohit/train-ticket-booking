const mongoose = require('mongoose');
const Seat = require('../models/Seat');
const Booking = require('../models/Booking');
const { generatePNR } = require('../utils/pnr');
const httpError = require('../utils/httpError');

/**
 * Book a seat.
 *
 * The lock is ONE atomic conditional update: the filter includes
 * `status: 'available'`, so if two requests race for the same seat, MongoDB
 * applies the update for only one of them. The other matches nothing -> 409.
 * (A read-then-write would let both pass the check.)
 */
async function bookSeat(userId, trainId, seatId) {
  const bookingId = new mongoose.Types.ObjectId();

  const seat = await Seat.findOneAndUpdate(
    { _id: seatId, trainId, status: 'available' },
    { $set: { status: 'booked', bookingId } },
    { new: true }
  );

  if (!seat) {
    // Distinguish "no such seat" from "already taken" for a clearer message.
    const exists = await Seat.exists({ _id: seatId, trainId });
    throw exists
      ? httpError(409, 'Seat already booked or unavailable')
      : httpError(404, 'Seat not found for this train');
  }

  try {
    // Retry a few times in the (unlikely) event of a PNR collision.
    for (let attempt = 0; attempt < 5; attempt++) {
      try {
        const booking = await Booking.create({
          _id: bookingId,
          pnr: generatePNR(),
          userId,
          trainId,
          seatId: seat._id,
          status: 'confirmed',
        });
        return { booking, seat };
      } catch (err) {
        const pnrCollision = err.code === 11000 && err.keyPattern && err.keyPattern.pnr;
        if (!pnrCollision || attempt === 4) throw err;
      }
    }
  } catch (err) {
    // Compensating action: booking record failed, so release the seat we locked.
    await Seat.updateOne(
      { _id: seat._id, bookingId },
      { $set: { status: 'available', bookingId: null } }
    );
    throw err;
  }
}

async function cancelBooking(userId, bookingId) {
  const booking = await Booking.findById(bookingId);
  if (!booking) throw httpError(404, 'Booking not found');
  if (booking.userId.toString() !== userId) throw httpError(403, 'You can only cancel your own bookings');
  if (booking.status !== 'confirmed') throw httpError(400, 'Booking is already cancelled');

  // Atomic status flip: if two cancel requests race, only one matches 'confirmed'.
  const updated = await Booking.findOneAndUpdate(
    { _id: booking._id, status: 'confirmed' },
    { $set: { status: 'cancelled', cancelledAt: new Date() } },
    { new: true }
  );
  if (!updated) throw httpError(400, 'Booking is already cancelled');

  // Release the seat only if it still points at this booking.
  await Seat.updateOne(
    { _id: booking.seatId, bookingId: booking._id },
    { $set: { status: 'available', bookingId: null } }
  );
  return updated;
}

async function getMyBookings(userId, { page, limit }) {
  const filter = { userId };
  const [items, total] = await Promise.all([
    Booking.find(filter)
      .sort({ bookedAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .populate('trainId', 'trainNumber name from to departureTime')
      .populate('seatId', 'seatNumber coach')
      .lean(),
    Booking.countDocuments(filter),
  ]);
  return { items, page, limit, total, pages: Math.max(1, Math.ceil(total / limit)) };
}

// Public lookup: returns only non-sensitive fields (no userId).
async function trackByPnr(pnr) {
  const booking = await Booking.findOne({ pnr: pnr.toUpperCase() })
    .populate('trainId', 'trainNumber name from to departureTime')
    .populate('seatId', 'seatNumber coach')
    .lean();
  if (!booking) throw httpError(404, 'No booking found for this PNR');
  return {
    pnr: booking.pnr,
    train: booking.trainId,
    seat: booking.seatId,
    status: booking.status,
    bookedAt: booking.bookedAt,
    cancelledAt: booking.cancelledAt,
  };
}

module.exports = { bookSeat, cancelBooking, getMyBookings, trackByPnr };
