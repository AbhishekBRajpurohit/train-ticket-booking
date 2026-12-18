const mongoose = require('mongoose');

// One document per physical seat. The booking lock lives on this document,
// which is what makes a single-document atomic update sufficient.
const seatSchema = new mongoose.Schema({
  trainId: { type: mongoose.Schema.Types.ObjectId, ref: 'Train', required: true },
  coach: { type: String, required: true },
  seatNumber: { type: String, required: true },
  status: { type: String, enum: ['available', 'booked'], default: 'available' },
  bookingId: { type: mongoose.Schema.Types.ObjectId, ref: 'Booking', default: null },
});

seatSchema.index({ trainId: 1, coach: 1, seatNumber: 1 }, { unique: true });

module.exports = mongoose.model('Seat', seatSchema);
