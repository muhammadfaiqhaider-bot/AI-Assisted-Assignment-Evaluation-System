const { randomBytes } = require('node:crypto');

function regenerateSession(req) {
  return new Promise((resolve, reject) => {
    req.session.regenerate((error) => {
      if (error) {
        reject(error);
        return;
      }

      resolve();
    });
  });
}

function saveSession(req) {
  return new Promise((resolve, reject) => {
    req.session.save((error) => {
      if (error) {
        reject(error);
        return;
      }

      resolve();
    });
  });
}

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

function createAuthController(authService, sessionCookieOptions, loginLimiter) {
  return {
    register: async (req, res) => {
      const user = await authService.register(req.body);
      res.status(201).json({ user });
    },

    login: async (req, res) => {
      let user;
      try {
        user = await authService.authenticate(req.body);
      } catch (error) {
        if (loginLimiter && error.statusCode === 401) {
          loginLimiter.recordFailure(req);
        }
        throw error;
      }
      if (loginLimiter) {
        loginLimiter.recordSuccess(req);
      }
      await regenerateSession(req);

      const csrfToken = randomBytes(32).toString('hex');
      req.session.userId = user.id;
      req.session.role = user.role;
      req.session.csrfToken = csrfToken;
      await saveSession(req);

      res.status(200).json({ user, csrfToken });
    },

    me: (req, res) => {
      res.status(200).json({
        user: req.authenticatedUser,
        csrfToken: req.session.csrfToken,
      });
    },

    logout: async (req, res) => {
      await destroySession(req);
      res.clearCookie(sessionCookieOptions.name, sessionCookieOptions.cookie);
      res.status(204).end();
    },
  };
}

module.exports = {
  createAuthController,
};
