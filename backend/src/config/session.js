const session = require('express-session');
const connectPgSimple = require('connect-pg-simple');
const database = require('./database');

const SESSION_COOKIE_NAME = 'assignment.sid';
const cookieOptions = {
  httpOnly: true,
  sameSite: 'lax',
  secure: process.env.NODE_ENV === 'production',
  path: '/',
};

function createSessionMiddleware() {
  if (!process.env.SESSION_SECRET) {
    throw new Error('SESSION_SECRET must be configured.');
  }

  const PgSession = connectPgSimple(session);
  const store = new PgSession({
    pool: database,
    tableName: 'user_sessions',
  });

  return session({
    name: SESSION_COOKIE_NAME,
    secret: process.env.SESSION_SECRET,
    store,
    resave: false,
    saveUninitialized: false,
    cookie: cookieOptions,
  });
}

module.exports = {
  SESSION_COOKIE_NAME,
  cookieOptions,
  createSessionMiddleware,
};
