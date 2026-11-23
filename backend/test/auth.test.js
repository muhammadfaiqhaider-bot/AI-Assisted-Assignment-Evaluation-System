const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const { createHmac, randomUUID } = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

const app = require('../src/app');
const database = require('../src/config/database');
const { cookieOptions, SESSION_COOKIE_NAME } = require('../src/config/session');
const { requireRole } = require('../src/middleware/authentication');
const { getTrustedOrigins } = require('../src/middleware/requestSecurity');

const frontendOrigin = process.env.FRONTEND_ORIGIN;
const teacherEmail = `teacher-${randomUUID()}@example.test`;
const studentEmail = `student-${randomUUID()}@example.test`;
const teacherPassword = `Teacher-${randomUUID()}-safe`;
const studentPassword = `Student-${randomUUID()}-safe`;
const createdEmails = [teacherEmail, studentEmail];
let server;
let baseUrl;
let teacherCookie;
let teacherCsrfToken;
let teacherSessionId;
let priorSessionId;

async function request(pathname, { method = 'GET', origin = frontendOrigin, cookie, csrfToken, body } = {}) {
  const headers = {};

  if (origin !== null) {
    headers.Origin = origin;
  }
  if (cookie) {
    headers.Cookie = cookie;
  }
  if (csrfToken) {
    headers['X-CSRF-Token'] = csrfToken;
  }
  if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }

  const response = await fetch(`${baseUrl}${pathname}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const responseText = await response.text();

  return {
    response,
    body: responseText ? JSON.parse(responseText) : null,
  };
}

function getCookiePair(response) {
  const setCookie = response.headers.get('set-cookie');
  return setCookie ? setCookie.split(';')[0] : null;
}

function getSessionId(cookiePair) {
  const encodedValue = cookiePair.slice(cookiePair.indexOf('=') + 1);
  const signedValue = decodeURIComponent(encodedValue);
  const signatureStart = signedValue.lastIndexOf('.');

  assert.ok(signedValue.startsWith('s:'));
  assert.notEqual(signatureStart, -1);
  return signedValue.slice(2, signatureStart);
}

function signSessionId(sessionId, secret) {
  const signature = createHmac('sha256', secret)
    .update(sessionId)
    .digest('base64')
    .replace(/=+$/, '');

  return `${sessionId}.${signature}`;
}

test.before(async () => {
  const migrationPath = path.join(__dirname, '..', 'migrations', '001_create_s01_tables.sql');
  await database.query(fs.readFileSync(migrationPath, 'utf8'));

  server = app.listen(0);
  await new Promise((resolve, reject) => {
    server.once('listening', resolve);
    server.once('error', reject);
  });
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

test.after(async () => {
  if (createdEmails.length) {
    await database.query(
      `DELETE FROM user_sessions
       WHERE sess ->> 'userId' IN (
         SELECT id::text FROM users WHERE email = ANY($1::text[])
       )`,
      [createdEmails],
    );
    await database.query('DELETE FROM users WHERE email = ANY($1::text[])', [createdEmails]);
  }

  if (priorSessionId) {
    await database.query('DELETE FROM user_sessions WHERE sid = $1', [priorSessionId]);
  }

  if (server) {
    await new Promise((resolve, reject) => {
      server.close((error) => (error ? reject(error) : resolve()));
    });
  }

  await database.end();
});

test('registers Teacher and Student accounts without creating sessions', async () => {
  const teacher = await request('/api/auth/register', {
    method: 'POST',
    body: { email: teacherEmail, password: teacherPassword, role: 'Teacher' },
  });
  const student = await request('/api/auth/register', {
    method: 'POST',
    body: { email: studentEmail, password: studentPassword, role: 'Student' },
  });
  const unauthenticatedMe = await request('/api/auth/me', { origin: null });

  assert.equal(teacher.response.status, 201);
  assert.equal(teacher.body.user.email, teacherEmail);
  assert.equal(teacher.body.user.role, 'Teacher');
  assert.equal(student.response.status, 201);
  assert.equal(student.body.user.role, 'Student');
  assert.equal(getCookiePair(teacher.response), null);
  assert.equal(getCookiePair(student.response), null);
  assert.equal(unauthenticatedMe.response.status, 401);
  assert.deepEqual(Object.keys(teacher.body.user).sort(), ['email', 'id', 'role']);
});

test('rejects invalid registration fields and roles', async () => {
  const invalidFields = await request('/api/auth/register', {
    method: 'POST',
    body: { email: 'not-an-email', password: '', role: 'Teacher' },
  });
  const invalidRole = await request('/api/auth/register', {
    method: 'POST',
    body: { email: `invalid-role-${randomUUID()}@example.test`, password: 'valid-password', role: 'Admin' },
  });

  assert.equal(invalidFields.response.status, 400);
  assert.equal(invalidRole.response.status, 400);
  assert.equal(invalidRole.body.error.code, 'INVALID_ROLE');
});

test('rejects duplicate email addresses', async () => {
  const duplicate = await request('/api/auth/register', {
    method: 'POST',
    body: { email: teacherEmail.toUpperCase(), password: 'another-password', role: 'Student' },
  });

  assert.equal(duplicate.response.status, 409);
  assert.equal(duplicate.body.error.code, 'EMAIL_ALREADY_REGISTERED');
});

test('stores an Argon2id hash instead of the submitted password', async () => {
  const result = await database.query(
    'SELECT password_hash FROM users WHERE email = $1',
    [teacherEmail],
  );
  const storedHash = result.rows[0].password_hash;

  assert.match(storedHash, /^\$argon2id\$/);
  assert.notEqual(storedHash, teacherPassword);
  assert.match(storedHash, /\$m=19456,t=2,p=1\$/);
});

test('rejects invalid credentials without creating an authenticated session', async () => {
  const invalidLogin = await request('/api/auth/login', {
    method: 'POST',
    body: { email: teacherEmail, password: 'incorrect-password' },
  });

  assert.equal(invalidLogin.response.status, 401);
  assert.equal(getCookiePair(invalidLogin.response), null);
});

test('regenerates the session on login and persists it in PostgreSQL', async () => {
  priorSessionId = `prelogin-${randomUUID()}`;
  await database.query(
    `INSERT INTO user_sessions (sid, sess, expire)
     VALUES ($1, $2::json, NOW() + INTERVAL '1 hour')`,
    [
      priorSessionId,
      JSON.stringify({
        cookie: {
          originalMaxAge: null,
          expires: null,
          httpOnly: true,
          path: '/',
          sameSite: 'lax',
          secure: false,
        },
      }),
    ],
  );
  const signedPriorId = signSessionId(priorSessionId, process.env.SESSION_SECRET);
  const priorCookie = `${SESSION_COOKIE_NAME}=${encodeURIComponent(`s:${signedPriorId}`)}`;
  const login = await request('/api/auth/login', {
    method: 'POST',
    cookie: priorCookie,
    body: { email: teacherEmail, password: teacherPassword },
  });

  assert.equal(login.response.status, 200);
  assert.equal(login.body.user.role, 'Teacher');
  assert.deepEqual(Object.keys(login.body.user).sort(), ['email', 'id', 'role']);
  assert.equal(typeof login.body.csrfToken, 'string');
  assert.equal(login.body.csrfToken.length, 64);

  teacherCookie = getCookiePair(login.response);
  teacherSessionId = getSessionId(teacherCookie);
  teacherCsrfToken = login.body.csrfToken;

  assert.notEqual(teacherSessionId, priorSessionId);
  const storedSessions = await database.query(
    'SELECT sid, sess FROM user_sessions WHERE sid = ANY($1::varchar[])',
    [[priorSessionId, teacherSessionId]],
  );
  assert.deepEqual(storedSessions.rows.map((row) => row.sid), [teacherSessionId]);
  assert.equal(storedSessions.rows[0].sess.userId, String(login.body.user.id));
  assert.equal(storedSessions.rows[0].sess.role, 'Teacher');
  assert.equal(storedSessions.rows[0].sess.csrfToken, teacherCsrfToken);

  const stalePreLoginSession = await request('/api/auth/me', {
    cookie: priorCookie,
    origin: null,
  });
  assert.equal(stalePreLoginSession.response.status, 401);

  const cookieHeader = login.response.headers.get('set-cookie');
  assert.match(cookieHeader, /HttpOnly/i);
  assert.match(cookieHeader, /SameSite=Lax/i);
  assert.equal(cookieOptions.secure, process.env.NODE_ENV === 'production');
  assert.equal(/;\s*Secure(?:;|$)/i.test(cookieHeader), cookieOptions.secure);
});

test('allows the localhost and 127.0.0.1 development origins', () => {
  assert.deepEqual(
    getTrustedOrigins('http://localhost:5173').sort(),
    ['http://127.0.0.1:5173', 'http://localhost:5173'].sort(),
  );
  assert.deepEqual(
    getTrustedOrigins('http://127.0.0.1:5173').sort(),
    ['http://127.0.0.1:5173', 'http://localhost:5173'].sort(),
  );
});

test('enables Secure cookies in the production configuration', () => {
  const secureSetting = execFileSync(
    process.execPath,
    ['-e', "process.env.NODE_ENV = 'production'; console.log(String(require('./src/config/session').cookieOptions.secure))"],
    { cwd: path.join(__dirname, '..'), encoding: 'utf8' },
  ).trim();

  assert.equal(secureSetting, 'true');
});

test('does not expose passwords, hashes, session identifiers, or secrets in API responses', async () => {
  const responseText = JSON.stringify((await request('/api/auth/me', {
    cookie: teacherCookie,
    origin: null,
  })).body);

  assert.doesNotMatch(responseText, /password|sessionId|sessionSecret|passwordHash/i);
  assert.doesNotMatch(responseText, new RegExp(teacherPassword));
  assert.doesNotMatch(responseText, new RegExp(process.env.SESSION_SECRET));
});

test('restores a session through /me without requiring an Origin header', async () => {
  const restored = await request('/api/auth/me', { cookie: teacherCookie, origin: null });

  assert.equal(restored.response.status, 200);
  assert.equal(restored.body.user.email, teacherEmail);
  assert.equal(restored.body.user.role, 'Teacher');
  assert.equal(restored.body.csrfToken, teacherCsrfToken);
});

test('rejects unauthenticated access to /me', async () => {
  const response = await request('/api/auth/me', { origin: null });

  assert.equal(response.response.status, 401);
  assert.equal(response.body.error.code, 'UNAUTHENTICATED');
});

test('rejects role access using a non-matching authenticated account role', async () => {
  const requireTeacher = requireRole('Teacher');
  const error = await new Promise((resolve) => {
    requireTeacher({ authenticatedUser: { role: 'Student' } }, {}, resolve);
  });

  assert.equal(error.statusCode, 403);
  assert.equal(error.code, 'FORBIDDEN');
});

test('validates trusted origins on register, login, and logout only', async () => {
  const badRegisterOrigin = await request('/api/auth/register', {
    method: 'POST',
    origin: 'https://untrusted.example',
    body: { email: `origin-${randomUUID()}@example.test`, password: 'valid-password', role: 'Student' },
  });
  const badLoginOrigin = await request('/api/auth/login', {
    method: 'POST',
    origin: 'https://untrusted.example',
    body: { email: teacherEmail, password: teacherPassword },
  });
  const badLogoutOrigin = await request('/api/auth/logout', {
    method: 'POST',
    origin: 'https://untrusted.example',
    cookie: teacherCookie,
    csrfToken: teacherCsrfToken,
  });

  assert.equal(badRegisterOrigin.response.status, 403);
  assert.equal(badLoginOrigin.response.status, 403);
  assert.equal(badLogoutOrigin.response.status, 403);
});

test('requires a valid session-associated CSRF token for logout', async () => {
  const missingToken = await request('/api/auth/logout', {
    method: 'POST',
    cookie: teacherCookie,
  });
  const invalidToken = await request('/api/auth/logout', {
    method: 'POST',
    cookie: teacherCookie,
    csrfToken: '0'.repeat(64),
  });

  assert.equal(missingToken.response.status, 403);
  assert.equal(invalidToken.response.status, 403);
});

test('logout destroys the session and prevents its reuse', async () => {
  const logout = await request('/api/auth/logout', {
    method: 'POST',
    cookie: teacherCookie,
    csrfToken: teacherCsrfToken,
  });

  assert.equal(logout.response.status, 204);
  assert.match(logout.response.headers.get('set-cookie'), /Expires=/i);

  const oldSession = await request('/api/auth/me', {
    cookie: teacherCookie,
    origin: null,
  });
  assert.equal(oldSession.response.status, 401);
});
