// Central error handler: every thrown/next(err) error ends up here.
module.exports = function errorHandler(err, req, res, next) { // eslint-disable-line no-unused-vars
  let status = err.status || 500;
  let message = err.message || 'Internal server error';

  if (err.code === 11000) {
    status = 409;
    message = 'Duplicate value: ' + Object.keys(err.keyPattern || {}).join(', ');
  } else if (err.name === 'CastError') {
    status = 400;
    message = `Invalid ${err.path}`;
  } else if (err.name === 'ValidationError') {
    status = 400;
  }

  if (status === 500) {
    console.error(err);
    message = 'Internal server error';
  }
  res.status(status).json({ message });
};
