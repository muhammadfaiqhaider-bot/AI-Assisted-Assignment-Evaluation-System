# Testing Evidence

Use this record to document test intent and actual outcomes for each
development slice. Proposed cases are not test results. Record only tests
that were actually run, and keep unexecuted cases marked **Not Run**.

## Reusable test record

Copy the fields below for each test case:

- **Slice ID:**
- **Test case ID:**
- **Requirement being tested:**
- **Test description:**
- **Preconditions:**
- **Test steps:**
- **Expected result:**
- **Actual result:**
- **Status:** Pass / Fail / Not Run
- **Evidence or notes:**
- **Bug/reference, if applicable:**

## S01 — Registration and Login

Results below reflect execution on 2026-11-20. The backend integration
suite in `backend/test/auth.test.js` completed with 14 passing tests and no
failures; frontend production build and dependency audit also completed.
Browser checks exercised both roles, refresh restoration, route guards and
logout. Tests used the configured project database, and temporary test
accounts were removed after execution. The HTTPS cookie scenario remains
Not Run.

### S01-T01 — Teacher registration with valid details

- **Requirement being tested:** FR-01 — Authentication and roles.
- **Test description:** Register a teacher with valid details.
- **Preconditions:** Registration flow is available; test email is unused.
- **Test steps:** Submit valid teacher registration details.
- **Expected result:** Registration succeeds and the account has the teacher
  role.
- **Actual result:** Pass — Teacher registration returned 201 with a safe
  profile; the browser flow also registered a Teacher account.
- **Status:** Pass.
- **Evidence or notes:** TBD.
- **Bug/reference, if applicable:** TBD.

### S01-T02 — Student registration with valid details

- **Requirement being tested:** FR-01 — Authentication and roles.
- **Test description:** Register a student with valid details.
- **Preconditions:** Registration flow is available; test email is unused.
- **Test steps:** Submit valid student registration details.
- **Expected result:** Registration succeeds and the account has the student
  role.
- **Actual result:** Pass — Student registration returned 201 with a safe
  profile; the browser flow also registered a Student account.
- **Status:** Pass.
- **Evidence or notes:** TBD.
- **Bug/reference, if applicable:** TBD.

### S01-T03 — Registration using an already registered email

- **Requirement being tested:** FR-01 — Authentication and roles.
- **Test description:** Attempt registration with an email already in use.
- **Preconditions:** An account with the test email exists.
- **Test steps:** Submit another registration using that email.
- **Expected result:** Registration is rejected; no duplicate account is
  created.
- **Actual result:** Pass — a case-normalized duplicate email returned 409;
  no second account was created.
- **Status:** Pass.
- **Evidence or notes:** TBD.
- **Bug/reference, if applicable:** TBD.

### S01-T04 — Registration with missing or invalid input

- **Requirement being tested:** FR-01 — Authentication and roles.
- **Test description:** Submit registration with missing or invalid input.
- **Preconditions:** Registration flow is available.
- **Test steps:** Submit a registration request with required input omitted
  or invalid.
- **Expected result:** Registration is rejected with an appropriate
  validation response; no account is created.
- **Actual result:** Pass — invalid email and empty password were rejected
  with HTTP 400 and no account was created.
- **Status:** Pass.
- **Evidence or notes:** TBD.
- **Bug/reference, if applicable:** TBD.

### S01-T05 — Verify password is stored as a hash, not plaintext

- **Requirement being tested:** Authentication security requirement —
  passwords are hashed.
- **Test description:** Inspect the stored credential representation for a
  test account.
- **Preconditions:** A test account has been registered in a safe test
  environment.
- **Test steps:** Inspect the stored password field using an approved
  non-production test method.
- **Expected result:** The stored value is a password hash and is not the
  submitted plaintext password.
- **Actual result:** Pass — the stored value used the Argon2id format and
  configured parameters; it did not equal the submitted password.
- **Status:** Pass.
- **Evidence or notes:** TBD.
- **Bug/reference, if applicable:** TBD.

### S01-T06 — Login with correct credentials

- **Requirement being tested:** FR-01 — Authentication and roles.
- **Test description:** Authenticate using a registered account's correct
  credentials.
- **Preconditions:** A test account exists.
- **Test steps:** Submit the account's correct credentials to login.
- **Expected result:** Login succeeds and establishes an authenticated
  session.
- **Actual result:** Pass — correct credentials returned HTTP 200 with a
  safe profile and CSRF token and established a session.
- **Status:** Pass.
- **Evidence or notes:** TBD.
- **Bug/reference, if applicable:** TBD.

### S01-T07 — Login with incorrect password

- **Requirement being tested:** FR-01 — Authentication and roles.
- **Test description:** Attempt login with an incorrect password.
- **Preconditions:** A test account exists.
- **Test steps:** Submit the account's email and an incorrect password.
- **Expected result:** Login is rejected and no authenticated session is
  established.
- **Actual result:** Pass — an incorrect password returned HTTP 401 and no
  authenticated session cookie was issued.
- **Status:** Pass.
- **Evidence or notes:** TBD.
- **Bug/reference, if applicable:** TBD.

### S01-T08 — Verify role-appropriate access

- **Requirement being tested:** FR-01 — Authentication and roles.
- **Test description:** Verify the frontend directs authenticated Teacher
  and Student users to their respective role-appropriate pages.
- **Preconditions:** Teacher and student test accounts exist.
- **Test steps:** Authenticate as each role and inspect the resulting
  frontend destination and route behavior.
- **Expected result:** Each user is directed to the page for their stored
  role. Frontend guards are treated only as usability controls; backend
  authorization is covered separately.
- **Actual result:** Pass — browser checks directed Teacher and Student
  accounts to their respective pages after login and refresh; each
  frontend guard redirected the other role to its own page. A backend
  middleware unit test rejected a Student for a Teacher-only role check.
- **Status:** Pass.
- **Evidence or notes:** TBD.
- **Bug/reference, if applicable:** TBD.

### S01-T09 — Verify protected endpoints reject unauthenticated requests

- **Requirement being tested:** FR-01 — Protected operations require
  authentication.
- **Test description:** Request a protected endpoint without an
  authenticated session.
- **Preconditions:** A protected endpoint is available.
- **Test steps:** Send a request without session credentials.
- **Expected result:** The request is rejected as unauthenticated.
- **Actual result:** Pass — unauthenticated `GET /api/auth/me` returned
  HTTP 401.
- **Status:** Pass.
- **Evidence or notes:** TBD.
- **Bug/reference, if applicable:** TBD.

### S01-T10 — Logout successfully

- **Requirement being tested:** FR-01 — Authentication and roles.
- **Test description:** Log out an authenticated test account.
- **Preconditions:** An authenticated session exists.
- **Test steps:** Submit the logout request.
- **Expected result:** Logout succeeds and the session is ended.
- **Actual result:** Pass — valid CSRF logout returned HTTP 204; the browser
  returned to the login page.
- **Status:** Pass.
- **Evidence or notes:** TBD.
- **Bug/reference, if applicable:** TBD.

### S01-T11 — Verify the session is no longer usable after logout

- **Requirement being tested:** FR-01 — Authentication and roles.
- **Test description:** Attempt to reuse the session after logout.
- **Preconditions:** A test account has logged out with its prior session
  credentials retained for the test.
- **Test steps:** Send a protected request using the prior session
  credentials.
- **Expected result:** The request is rejected; the logged-out session is no
  longer usable.
- **Actual result:** Pass — reusing the pre-logout cookie for `/api/auth/me`
  returned HTTP 401.
- **Status:** Pass.
- **Evidence or notes:** TBD.
- **Bug/reference, if applicable:** TBD.

### S01-T12 — Reject registration with an invalid role

- **Requirement being tested:** FR-01 — Registration accepts only Teacher
  or Student roles.
- **Test description:** Attempt registration with a role outside the
  supported Teacher and Student choices.
- **Preconditions:** Registration endpoint is available; test email is
  unused.
- **Test steps:** Submit otherwise valid registration fields with an
  unsupported role value.
- **Expected result:** The backend rejects the request; no account or
  authenticated session is created.
- **Actual result:** Pass — an unsupported role returned HTTP 400 and
  created no account or session.
- **Status:** Pass.
- **Evidence or notes:** TBD.
- **Bug/reference, if applicable:** TBD.

### S01-T14 — Regenerate session identifier after login

- **Requirement being tested:** ADR-004 — Session regeneration after login.
- **Test description:** Verify successful login replaces the pre-login
  session identifier.
- **Preconditions:** A test account exists; the test client can retain and
  compare cookie identifiers without recording their secret values.
- **Test steps:** Establish an unauthenticated session, record its
  identifier securely for comparison, log in, then compare the identifier
  from the response.
- **Expected result:** The post-login session identifier differs from the
  pre-login identifier, and the pre-login identifier cannot authenticate a
  protected request.
- **Actual result:** Pass — login returned a different session identifier;
  the old PostgreSQL session row was removed and the new session row
  contained the authenticated user and role. Reusing the pre-login session
  for `/api/auth/me` returned HTTP 401.
- **Status:** Pass.
- **Evidence or notes:** TBD; redact cookie values from evidence.
- **Bug/reference, if applicable:** TBD.

### S01-T16 — Enforce CSRF protection for cookie-authenticated changes

- **Requirement being tested:** ADR-004 / AGENTS security requirements —
  session-associated CSRF protection for cookie-based authentication.
- **Test description:** Verify the session-associated token is required in
  `X-CSRF-Token` for authenticated state-changing requests.
- **Preconditions:** An authenticated test session exists; login or
  `/api/auth/me` has returned that session's CSRF token.
- **Test steps:** Submit a state-changing request with the session cookie
  but missing or invalid `X-CSRF-Token`, then repeat with the returned
  token in that header.
- **Expected result:** Missing/invalid token is rejected without applying
  the change; the valid token passes CSRF validation subject to normal
  authorization and input checks.
- **Actual result:** Pass — missing and invalid CSRF tokens returned HTTP
  403; the session-associated token permitted logout.
- **Status:** Pass.
- **Evidence or notes:** TBD; do not record raw token or cookie values.
- **Bug/reference, if applicable:** TBD.

### S01-T17 — Exclude passwords and password hashes from API responses

- **Requirement being tested:** S01 acceptance criterion 8 — Credentials
  and session secrets are never returned in API responses.
- **Test description:** Inspect successful registration, login and current
  user (`/api/auth/me`) response bodies for prohibited credential fields.
- **Preconditions:** Registration, login and `/api/auth/me` endpoints are
  implemented in a safe test environment.
- **Test steps:** Capture each response body and check for plaintext
  password, password hash, session ID and session secret fields.
- **Expected result:** Responses contain no prohibited fields. Login and
  `/api/auth/me` return the expected session-associated CSRF token; that
  token is not a session ID or session secret. Redact token values from
  evidence.
- **Actual result:** Pass — registration and login returned only safe
  profile fields; `/api/auth/me` exposed no password, hash, session ID or
  session secret; logout returned no body.
- **Status:** Pass.
- **Evidence or notes:** TBD; redact cookies and secrets from captured
  evidence.
- **Bug/reference, if applicable:** TBD.

### S01-T18 — Verify session cookie security attributes

- **Requirement being tested:** S01 acceptance criterion 13 / ADR-004 —
  approved session cookie settings.
- **Test description:** Inspect the login response's session cookie
  attributes in the intended same-site HTTPS test environment.
- **Preconditions:** Login is implemented and reachable over HTTPS in the
  test environment.
- **Test steps:** Log in with a valid test account and inspect cookie
  attributes without recording the cookie value.
- **Expected result:** The cookie is HTTP-only, uses SameSite=Lax, and has
  Secure enabled under HTTPS.
- **Actual result:** Not Run — the local HTTP response had HttpOnly and
  SameSite=Lax attributes, and a configuration test confirmed Secure is
  enabled in production. No HTTPS test environment was available to verify
  the Secure attribute on an actual HTTPS response.
- **Status:** Not Run.
- **Evidence or notes:** TBD; redact cookie values.
- **Bug/reference, if applicable:** TBD.

### S01-T19 — Verify sessions use PostgreSQL-backed storage

- **Requirement being tested:** S01 acceptance criterion 12 / ADR-004 —
  PostgreSQL-backed session storage.
- **Test description:** Verify an authenticated session is persisted by
  the configured PostgreSQL-backed session store.
- **Preconditions:** A test database and the configured session
  store are available.
- **Test steps:** Authenticate a test account, then verify through an
  approved test-only inspection that its session is present in the
  PostgreSQL-backed store, not only in process memory.
- **Expected result:** The session is stored by the PostgreSQL-backed
  session store; evidence contains no session secret or raw cookie value.
- **Actual result:** Pass — the authenticated session was found in the
  PostgreSQL `user_sessions` table with the expected user, role and CSRF
  token.
- **Status:** Pass.
- **Evidence or notes:** TBD.
- **Bug/reference, if applicable:** TBD.

### S01-T20 — Registration does not automatically log the user in

- **Requirement being tested:** Confirmed S01 registration behavior.
- **Test description:** Verify successful registration creates an account
  but does not establish an authenticated session.
- **Preconditions:** Registration endpoint is available; test email is
  unused.
- **Test steps:** Register a Teacher or Student and then request
  `/api/auth/me` without logging in.
- **Expected result:** Registration succeeds without establishing an
  authenticated session; `/api/auth/me` rejects the request as
  unauthenticated.
- **Actual result:** Pass — registration issued no session cookie and an
  immediate unauthenticated `/api/auth/me` request returned HTTP 401.
- **Status:** Pass.
- **Evidence or notes:** TBD.
- **Bug/reference, if applicable:** TBD.

### S01-T21 — Restore authentication state with `/api/auth/me`

- **Requirement being tested:** Confirmed `GET /api/auth/me` contract.
- **Test description:** Verify the frontend can restore the current user's
  safe profile and CSRF token after a refresh.
- **Preconditions:** A test user has logged in; its session cookie is
  retained by the test client.
- **Test steps:** Simulate a frontend refresh and call `/api/auth/me` with
  the valid session cookie and permitted origin.
- **Expected result:** The response identifies the authenticated account
  with safe profile fields and includes that session's CSRF token; it
  exposes no session ID or session secret.
- **Actual result:** Pass — `/api/auth/me` returned the safe profile and
  session CSRF token; browser refresh restored both role-specific pages.
- **Status:** Pass.
- **Evidence or notes:** TBD; redact cookie and CSRF token values.
- **Bug/reference, if applicable:** TBD.

### S01-T22 — Validate request origins on authentication endpoints

- **Requirement being tested:** Confirmed S01 origin-validation decision.
- **Test description:** Verify authentication endpoints reject requests
  from an untrusted origin on state-changing endpoints.
- **Preconditions:** The test environment has a configured trusted origin,
  test accounts and an authenticated session for protected requests.
- **Test steps:** Send requests to `POST /api/auth/register` and
  `POST /api/auth/login` with an untrusted origin. Send
  `POST /api/auth/logout` with an untrusted origin and a valid session and
  CSRF token so the origin check is independently exercised.
- **Expected result:** Each state-changing authentication endpoint rejects
  the untrusted origin according to the agreed error response; no account
  or session state is changed. `GET /api/auth/me` is not part of this test
  and does not require an Origin header.
- **Actual result:** Pass — untrusted origins were rejected with HTTP 403
  on register, login and logout. Authenticated read-only `/me` succeeded
  without an Origin header.
- **Status:** Pass.
- **Evidence or notes:** TBD; record the configured origins, not secrets.
- **Bug/reference, if applicable:** TBD.

## Later-slice proposed authorization tests

These cases are not part of S01. Keep them **Not Run** until a later slice
implements a suitable role-protected backend endpoint.

### AUTH-LATER-T01 — Reject client-side role and user-ID tampering

- **Slice ID:** TBD — first slice with a suitable role-protected backend
  endpoint.
- **Requirement being tested:** Backend authorization uses authenticated
  identity and the stored role, not client-supplied claims.
- **Test description:** Attempt to change the effective role or identity
  by adding or altering role/user-ID fields in a request.
- **Preconditions:** A Student test account and an operation requiring
  Teacher authorization are available.
- **Test steps:** Authenticate as the Student and submit the
  teacher-protected request with tampered `role` and/or `userId` fields
  claiming Teacher access.
- **Expected result:** The backend does not grant additional access based
  on those fields; authorization uses the authenticated account's stored
  role and identity.
- **Actual result:** Not Run.
- **Status:** Not Run.
- **Evidence or notes:** TBD.
- **Bug/reference, if applicable:** TBD.

### AUTH-LATER-T02 — Reject unauthorized role access at the backend

- **Slice ID:** TBD — first slice with a suitable role-protected backend
  endpoint.
- **Requirement being tested:** FR-01 / ADR-004 — Backend-enforced roles
  and authorization.
- **Test description:** Attempt to access a Teacher-only backend endpoint
  as an authenticated Student.
- **Preconditions:** Student and Teacher test accounts exist; a
  Teacher-protected endpoint is available.
- **Test steps:** Authenticate as Student and request the Teacher-only
  endpoint without adding tampered role or user-ID fields.
- **Expected result:** The backend rejects the request; frontend route
  guards do not affect this authorization result.
- **Actual result:** Not Run.
- **Status:** Not Run.
- **Evidence or notes:** TBD.
- **Bug/reference, if applicable:** TBD.

