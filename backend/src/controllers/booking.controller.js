const bookingService = require('../services/booking.service');

exports.create = async (req, res, next) => {
  try {
    const { trainId, seatId } = req.body;
    const { booking, seat } = await bookingService.bookSeat(req.user.id, trainId, seatId);
    res.status(201).json({
      booking: {
        id: booking._id,
        pnr: booking.pnr,
        status: booking.status,
        bookedAt: booking.bookedAt,
        trainId: booking.trainId,
      },
      seat: { id: seat._id, seatNumber: seat.seatNumber, coach: seat.coach },
      pnr: booking.pnr,
    });
  } catch (e) { next(e); }
};
exports.mine = async (req, res, next) => {
  try { res.json(await bookingService.getMyBookings(req.user.id, req.query)); } catch (e) { next(e); }
};
exports.track = async (req, res, next) => {
  try { res.json(await bookingService.trackByPnr(req.params.pnr)); } catch (e) { next(e); }
};
exports.cancel = async (req, res, next) => {
  try { res.json({ booking: await bookingService.cancelBooking(req.user.id, req.params.id) }); } catch (e) { next(e); }
};
