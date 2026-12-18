const mongoose = require('mongoose');

const trainSchema = new mongoose.Schema({
  trainNumber: { type: String, required: true, unique: true },
  name: { type: String, required: true },
  from: { type: String, required: true },
  to: { type: String, required: true },
  departureTime: { type: String, required: true },
  coaches: { type: [String], required: true },
  rows: { type: Number, required: true },
  cols: { type: Number, required: true },
});

trainSchema.index({ from: 1, to: 1 });

module.exports = mongoose.model('Train', trainSchema);
