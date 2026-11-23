const HttpError = require('./httpError');

const VALID_ROLES = new Set(['Teacher', 'Student']);

function destroySession(req) {
  return new Promise((resolve, reject) => {
    req.session.destroy((error) => {
      if (error) {
        reject(error);
        return;
      }

      resolve();
    });
  });
}

function createRequireAuthentication(userRepository) {
  return async function requireAuthentication(req, res, next) {
    // Several routers share the /api/classrooms mount; verify once per request.
    if (req.authenticatedUser) {
      return next();
    }

    const userId = req.session && req.session.userId;
    const sessionRole = req.session && req.session.role;

    if (!userId || !VALID_ROLES.has(sessionRole)) {
      return next(new HttpError(401, 'UNAUTHENTICATED', 'Authentication is required.'));
    }

    const user = await userRepository.findById(userId);

    if (!user || user.role !== sessionRole) {
      await destroySession(req);
      return next(new HttpError(401, 'UNAUTHENTICATED', 'Authentication is required.'));
    }

    req.authenticatedUser = user;
    return next();
  };
}

function requireRole(...allowedRoles) {
  return function authorizeRole(req, res, next) {
    if (!req.authenticatedUser) {
      return next(new HttpError(401, 'UNAUTHENTICATED', 'Authentication is required.'));
    }

    if (!allowedRoles.includes(req.authenticatedUser.role)) {
      return next(new HttpError(403, 'FORBIDDEN', 'You are not allowed to access this resource.'));
    }

    return next();
  };
}

module.exports = {
  createRequireAuthentication,
  requireRole,
};
