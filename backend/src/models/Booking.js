const mongoose = require('mongoose');

const bookingSchema = new mongoose.Schema({
  pnr: { type: String, required: true, unique: true },
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  trainId: { type: mongoose.Schema.Types.ObjectId, ref: 'Train', required: true },
  seatId: { type: mongoose.Schema.Types.ObjectId, ref: 'Seat', required: true },
  status: { type: String, enum: ['confirmed', 'cancelled'], default: 'confirmed' },
  bookedAt: { type: Date, default: Date.now },
  cancelledAt: { type: Date, default: null },
});

// "My bookings" query: filter by user, newest first.
bookingSchema.index({ userId: 1, bookedAt: -1 });

module.exports = mongoose.model('Booking', bookingSchema);
