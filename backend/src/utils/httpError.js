// Small helper so services can throw errors that carry an HTTP status.
function httpError(status, message) {
  const err = new Error(message);
  err.status = status;
  return err;
}
module.exports = httpError;
