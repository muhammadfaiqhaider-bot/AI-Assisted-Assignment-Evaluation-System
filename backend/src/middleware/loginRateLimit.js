const HttpError = require('./httpError');

// Small in-memory limiter for failed logins. It lives in the single backend
// process (layered monolith), so no external store is needed. Counters reset
// when the process restarts.
function createLoginRateLimiter(options = {}) {
  const maxFailures = options.maxFailures || 5;
  const maxFailuresPerAddress = options.maxFailuresPerAddress || 50;
  const windowMs = options.windowMs || 10 * 60 * 1000;
  const now = options.now || Date.now;
  const failures = new Map();

  function keysFor(req) {
    const address = req.ip || 'unknown';
    const email = req.body && typeof req.body.email === 'string'
      ? req.body.email.trim().toLowerCase().slice(0, 254)
      : '';
    return [
      { key: `account:${email}|${address}`, limit: maxFailures },
      { key: `address:${address}`, limit: maxFailuresPerAddress },
    ];
  }

  function prune() {
    if (failures.size < 5000) {
      return;
    }
    const current = now();
    for (const [key, entry] of failures) {
      if (entry.resetAt <= current) {
        failures.delete(key);
      }
    }
  }

  function guard(req, res, next) {
    const current = now();
    for (const { key, limit } of keysFor(req)) {
      const entry = failures.get(key);
      if (entry && entry.resetAt > current && entry.count >= limit) {
        res.setHeader('Retry-After', Math.ceil((entry.resetAt - current) / 1000));
        return next(new HttpError(
          429,
          'TOO_MANY_LOGIN_ATTEMPTS',
          'Too many failed sign-in attempts. Please wait a few minutes and try again.',
        ));
      }
    }
    return next();
  }

  function recordFailure(req) {
    prune();
    const current = now();
    for (const { key } of keysFor(req)) {
      const entry = failures.get(key);
      if (!entry || entry.resetAt <= current) {
        failures.set(key, { count: 1, resetAt: current + windowMs });
      } else {
        entry.count += 1;
      }
    }
  }

  function recordSuccess(req) {
    failures.delete(keysFor(req)[0].key);
  }

  return { guard, recordFailure, recordSuccess };
}

module.exports = { createLoginRateLimiter };
