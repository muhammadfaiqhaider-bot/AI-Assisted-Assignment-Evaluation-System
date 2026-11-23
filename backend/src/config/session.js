const session = require('express-session');
const connectPgSimple = require('connect-pg-simple');
const database = require('./database');

const SESSION_COOKIE_NAME = 'assignment.sid';
const DEFAULT_SESSION_HOURS = 8;
const sessionHours = Number(process.env.SESSION_MAX_AGE_HOURS || DEFAULT_SESSION_HOURS);
if (!Number.isFinite(sessionHours) || sessionHours <= 0 || sessionHours > 720) {
  throw new Error('SESSION_MAX_AGE_HOURS must be a number between 0 and 720.');
}

const cookieOptions = {
  httpOnly: true,
  maxAge: sessionHours * 60 * 60 * 1000,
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
    rolling: true,
    saveUninitialized: false,
    cookie: cookieOptions,
  });
}

module.exports = {
  SESSION_COOKIE_NAME,
  cookieOptions,
  createSessionMiddleware,
};
