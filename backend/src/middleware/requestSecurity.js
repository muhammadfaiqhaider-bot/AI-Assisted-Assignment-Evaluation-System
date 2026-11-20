const { timingSafeEqual } = require('node:crypto');
const HttpError = require('./httpError');

function createTrustedOriginValidator(trustedOrigin) {
  return function validateTrustedOrigin(req, res, next) {
    if (req.get('Origin') !== trustedOrigin) {
      return next(new HttpError(403, 'INVALID_ORIGIN', 'Request origin is not allowed.'));
    }

    return next();
  };
}

function requireCsrfToken(req, res, next) {
  const expectedToken = req.session && req.session.csrfToken;
  const providedToken = req.get('X-CSRF-Token');

  if (
    typeof expectedToken !== 'string'
    || typeof providedToken !== 'string'
    || !/^[a-f0-9]{64}$/i.test(providedToken)
  ) {
    return next(new HttpError(403, 'INVALID_CSRF_TOKEN', 'A valid CSRF token is required.'));
  }

  const expectedBuffer = Buffer.from(expectedToken, 'hex');
  const providedBuffer = Buffer.from(providedToken, 'hex');

  if (
    expectedBuffer.length !== providedBuffer.length
    || !timingSafeEqual(expectedBuffer, providedBuffer)
  ) {
    return next(new HttpError(403, 'INVALID_CSRF_TOKEN', 'A valid CSRF token is required.'));
  }

  return next();
}

module.exports = {
  createTrustedOriginValidator,
  requireCsrfToken,
};
