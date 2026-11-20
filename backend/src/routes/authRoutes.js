const express = require('express');
const { createRequireAuthentication } = require('../middleware/authentication');
const {
  createTrustedOriginValidator,
  requireCsrfToken,
} = require('../middleware/requestSecurity');

function createAuthRouter(authController, userRepository, trustedOrigin) {
  const router = express.Router();
  const requireAuthentication = createRequireAuthentication(userRepository);
  const validateTrustedOrigin = createTrustedOriginValidator(trustedOrigin);

  router.post('/register', validateTrustedOrigin, authController.register);
  router.post('/login', validateTrustedOrigin, authController.login);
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
