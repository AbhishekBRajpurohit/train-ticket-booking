const trainService = require('../services/train.service');

exports.list = async (req, res, next) => {
  try { res.json(await trainService.listTrains(req.query)); } catch (e) { next(e); }
};
exports.get = async (req, res, next) => {
  try { res.json(await trainService.getTrain(req.params.id)); } catch (e) { next(e); }
};
exports.seats = async (req, res, next) => {
  try { res.json(await trainService.getSeatMap(req.params.id)); } catch (e) { next(e); }
};
