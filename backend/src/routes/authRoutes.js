const express = require('express');
const { createRequireAuthentication } = require('../middleware/authentication');
const {
  createTrustedOriginValidator,
  requireCsrfToken,
} = require('../middleware/requestSecurity');

function createAuthRouter(authController, userRepository, trustedOrigin, loginLimiter) {
  const router = express.Router();
  const requireAuthentication = createRequireAuthentication(userRepository);
  const validateTrustedOrigin = createTrustedOriginValidator(trustedOrigin);

  router.post('/register', validateTrustedOrigin, authController.register);
  const loginGuard = loginLimiter ? [loginLimiter.guard] : [];
  router.post('/login', validateTrustedOrigin, ...loginGuard, authController.login);
  router.get('/me', requireAuthentication, authController.me);
  router.post(
    '/logout',
    validateTrustedOrigin,
    requireAuthentication,
    requireCsrfToken,
    authController.logout,
  );

  return router;
}

module.exports = createAuthRouter;
