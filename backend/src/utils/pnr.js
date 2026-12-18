// PNR format: TR-<year>-<6 random digits>. Uniqueness is enforced by a unique
// index on Booking.pnr; bookSeat retries if a collision happens.
function generatePNR() {
  const year = new Date().getFullYear();
  const rand = Math.floor(100000 + Math.random() * 900000);
  return `TR-${year}-${rand}`;
}
module.exports = { generatePNR };
