require('dotenv').config();
const mongoose = require('mongoose');
const Train = require('../models/Train');
const Seat = require('../models/Seat');
const Booking = require('../models/Booking');

const trains = [
  { trainNumber: '12951', name: 'Mumbai Rajdhani', from: 'Mumbai', to: 'Delhi', departureTime: '16:25', coaches: ['A', 'B'], rows: 5, cols: 4 },
  { trainNumber: '12009', name: 'Shatabdi Express', from: 'Mumbai', to: 'Ahmedabad', departureTime: '06:25', coaches: ['A'], rows: 5, cols: 4 },
  { trainNumber: '12002', name: 'Bhopal Shatabdi', from: 'Delhi', to: 'Bhopal', departureTime: '06:00', coaches: ['A', 'B'], rows: 4, cols: 4 },
  { trainNumber: '12627', name: 'Karnataka Express', from: 'Bengaluru', to: 'Delhi', departureTime: '19:20', coaches: ['A', 'B', 'C'], rows: 5, cols: 4 },
  { trainNumber: '12608', name: 'Lalbagh Express', from: 'Bengaluru', to: 'Chennai', departureTime: '15:30', coaches: ['A', 'B'], rows: 5, cols: 4 },
  { trainNumber: '12301', name: 'Howrah Rajdhani', from: 'Delhi', to: 'Kolkata', departureTime: '16:55', coaches: ['A', 'B'], rows: 5, cols: 4 },
];

async function seed() {
  await mongoose.connect(process.env.MONGO_URI);
  await Promise.all([Train.deleteMany({}), Seat.deleteMany({}), Booking.deleteMany({})]);

  for (const t of trains) {
    const train = await Train.create(t);
    const seats = [];
    for (const coach of train.coaches) {
      for (let n = 1; n <= train.rows * train.cols; n++) {
        seats.push({ trainId: train._id, coach, seatNumber: `${coach}-${n}`, status: 'available' });
      }
    }
    await Seat.insertMany(seats);
  }
  console.log(`Seeded ${trains.length} trains with seats`);
  await mongoose.disconnect();
}

seed().catch((e) => { console.error(e); process.exit(1); });
