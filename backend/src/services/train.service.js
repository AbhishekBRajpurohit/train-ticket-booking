const Train = require('../models/Train');
const Seat = require('../models/Seat');
const httpError = require('../utils/httpError');

const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

async function listTrains({ from, to }) {
  const filter = {};
  // Case-insensitive exact match on city name (input escaped to avoid regex injection).
  if (from) filter.from = new RegExp(`^${escapeRegex(from)}$`, 'i');
  if (to) filter.to = new RegExp(`^${escapeRegex(to)}$`, 'i');
  return Train.find(filter).sort({ departureTime: 1 });
}

async function getTrain(id) {
  const train = await Train.findById(id);
  if (!train) throw httpError(404, 'Train not found');
  return train;
}

// Returns { coachA: [{ id, seatNumber, status }], ... } shaped as { A: [...], B: [...] }
async function getSeatMap(trainId) {
  await getTrain(trainId);
  const seats = await Seat.find({ trainId }).select('coach seatNumber status').lean();
  const num = (s) => parseInt(s.seatNumber.split('-')[1], 10);
  const map = {};
  for (const s of seats) {
    (map[s.coach] ||= []).push({ id: s._id, seatNumber: s.seatNumber, status: s.status, _n: num(s) });
  }
  for (const coach of Object.keys(map)) {
    map[coach].sort((a, b) => a._n - b._n).forEach((s) => delete s._n);
  }
  return map;
}

module.exports = { listTrains, getTrain, getSeatMap };
