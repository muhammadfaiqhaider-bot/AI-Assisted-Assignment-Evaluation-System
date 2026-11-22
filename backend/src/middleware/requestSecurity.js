const { timingSafeEqual } = require('node:crypto');
const HttpError = require('./httpError');

function getTrustedOrigins(trustedOrigin) {
  const origins = new Set([trustedOrigin]);

  try {
    const parsed = new URL(trustedOrigin);
    if (parsed.hostname === 'localhost') {
      parsed.hostname = '127.0.0.1';
      origins.add(parsed.origin);
    } else if (parsed.hostname === '127.0.0.1') {
      parsed.hostname = 'localhost';
      origins.add(parsed.origin);
    }
  } catch {}

  return [...origins];
}

function createTrustedOriginValidator(trustedOrigins) {
  const allowedOrigins = new Set(
    Array.isArray(trustedOrigins) ? trustedOrigins : [trustedOrigins],
  );

  return function validateTrustedOrigin(req, res, next) {
    if (!allowedOrigins.has(req.get('Origin'))) {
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
  getTrustedOrigins,
  requireCsrfToken,
};
