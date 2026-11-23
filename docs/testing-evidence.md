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

## S02 — Classroom Management

### S02 test run record

- **Run date:** 2026-11-21; rerun requested by the student on the same date.
- **Environment:** Windows; Node.js `v24.11.1`; npm `11.6.2`; Vite
  `6.4.6`; branch `feature/slice-02-classroom-management`.
- **Command:** `node --test --test-reporter=tap backend/test/classrooms.test.js`
- **Preconditions:** Backend and frontend dependencies had been installed
  from their existing lockfiles. The focused tests start an ephemeral local
  HTTP server; they do not need a PostgreSQL service or `.env`.
- **Test boundary:** The suite mounts the real classroom router,
  controller, service and authentication/role middleware. It supplies
  test-only sessions, a test user repository and an in-memory classroom
  repository. It does **not** start the production `app.js`, exercise
  `express-session`/PostgreSQL session storage, or verify database
  persistence.
- **Overall result:** **8 passed, 0 failed, 0 skipped**; TAP-reported
  duration `362.9557 ms`.
- **Raw TAP summary from the rerun:**

  ```text
  1..8
  # tests 8
  # suites 0
  # pass 8
  # fail 0
  # cancelled 0
  # skipped 0
  # todo 0
  # duration_ms 362.9557
  ```

### S02-T01 — Create classrooms and validate input / roles

- **Requirement being tested:** PRD FR-02; only an authenticated Teacher
  can create a named classroom.
- **Test description:** Exercise classroom creation, trimming and required
  name validation, generated code shape, and Student role rejection.
- **Preconditions:** Test HTTP server is listening; the test session
  adapter maps fixed Teacher and Student sessions to their corresponding
  test users.
- **Test steps:** POST a classroom name with surrounding spaces; POST a
  whitespace-only name; attempt classroom creation as a Student.
- **Expected result:** Valid creation returns `201`, a trimmed name, an
  empty member count and a valid 10-character code. Blank names return
  `400`; Students receive `403` for teacher-only creation.
- **Actual result:** Pass — all three status codes and returned fields
  matched the expected results.
- **Status:** Pass.
- **Evidence or notes:** Automated test in
  [classrooms.test.js](../backend/test/classrooms.test.js),
  `creates teacher-owned classrooms and validates names and role access`.
- **Bug/reference, if applicable:** None observed in this test.

### S02-T02 — Join a classroom and enforce detail visibility

- **Requirement being tested:** PRD FR-02 / FR-03; a Student joins using a
  valid code, and classroom data is scoped to owners and members.
- **Test description:** Check invalid, lowercase-valid and duplicate join
  codes, plus the visibility of classroom details for a Teacher, a member
  Student and a different Teacher.
- **Preconditions:** A Teacher has created a classroom; test Teacher and
  Student sessions are available.
- **Test steps:** Submit a malformed code; join with the valid code in
  lowercase; attempt the same join again; fetch owner details, member
  details and details as a non-owning Teacher.
- **Expected result:** Invalid code returns `404`; valid normalized code
  joins successfully; duplicate membership returns `409`. The owner sees
  the roster and code, a joined Student sees neither, and a non-owning
  Teacher cannot access the classroom.
- **Actual result:** Pass — invalid/duplicate joins returned `404`/`409`,
  the lowercase code joined successfully, owner details included the
  member email, Student details omitted code and roster, and the other
  Teacher received `404`.
- **Status:** Pass.
- **Evidence or notes:** Automated test in
  [classrooms.test.js](../backend/test/classrooms.test.js),
  `students join by code while classroom details remain scoped to members`.
- **Bug/reference, if applicable:** None observed in this test.

### S02-T03 — Rename a classroom with owner authorization

- **Requirement being tested:** PRD FR-02; classroom management is
  restricted to its owning Teacher.
- **Test description:** Verify owner rename succeeds and Student/other
  Teacher attempts are denied.
- **Preconditions:** A classroom exists and the test has owner, second
  Teacher and Student sessions.
- **Test steps:** PATCH the classroom name as the owner; repeat as another
  Teacher and as a Student.
- **Expected result:** The owner receives `200` with the updated name;
  the other Teacher receives `404`; the Student receives `403`.
- **Actual result:** Pass — responses were `200`, `404` and `403`
  respectively; the name was changed only by the owner request.
- **Status:** Pass.
- **Evidence or notes:** Automated test in
  [classrooms.test.js](../backend/test/classrooms.test.js),
  `teachers can rename classrooms but cannot manage another teacher’s classroom`.
- **Bug/reference, if applicable:** None observed in this test.

### S02-T04 — Regenerate a join code

- **Requirement being tested:** PRD FR-03; regeneration invalidates the
  prior code without removing existing members.
- **Test description:** Join with the original code, regenerate it, then
  test both codes and inspect membership.
- **Preconditions:** A Teacher-owned classroom and two Student test
  sessions are available.
- **Test steps:** Join the first Student; POST to the classroom's
  `/join-code` endpoint; try the old code as the second Student; join with
  the replacement code; fetch the owner's classroom details.
- **Expected result:** Regeneration returns a different code. The old code
  is rejected, the new code is accepted and the first Student remains a
  member.
- **Actual result:** Pass — old code returned `404`; the replacement
  code joined the second Student; owner details contained both members
  and `memberCount` was `2`.
- **Status:** Pass.
- **Evidence or notes:** Automated test in
  [classrooms.test.js](../backend/test/classrooms.test.js),
  `regenerating a code invalidates it without removing existing members`.
- **Bug/reference, if applicable:** None observed in this test.

### S02-T05 — Remove a Student or leave a classroom

- **Requirement being tested:** PRD FR-03; Teachers can remove a member,
  Students can leave, and membership removal does not grant continued
  access.
- **Test description:** Create two memberships, remove one as Teacher,
  have the other Student leave, then verify the former members no longer
  have membership-scoped access.
- **Preconditions:** A Teacher-owned classroom and two Student sessions
  are available.
- **Test steps:** Join both Students; DELETE one Student's membership as
  the owner; DELETE the other Student's own membership; inspect the
  teacher's member count; request details and attempt to leave again as
  the former members.
- **Expected result:** Removal and leave return `204`; both operations
  remove only membership rows. A removed Student cannot access
  membership-scoped details, and a repeated leave returns `404`.
- **Actual result:** Pass — both mutations returned `204`, member count
  became zero, former-member detail requests returned `404`, and repeated
  leave returned `404`.
- **Status:** Pass.
- **Evidence or notes:** The in-memory test repository tracks memberships
  only; this test does not inspect academic-record tables. The production
  implementation's persistence behavior still requires database
  verification.
- **Bug/reference, if applicable:** None observed in this test.

### S02-T06 — Require trusted origin and CSRF token

- **Requirement being tested:** ADR-004 and the Slice 02 mutation
  contract; cookie-authenticated changes require origin and CSRF checks.
- **Test description:** Attempt teacher classroom creation using an
  untrusted origin and with the CSRF header omitted.
- **Preconditions:** A valid test Teacher session and configured trusted
  origin are supplied by the test setup.
- **Test steps:** POST with an untrusted Origin and valid CSRF token; POST
  with trusted Origin and no CSRF token.
- **Expected result:** Both requests are rejected with `403`; the
  respective error codes identify invalid origin and invalid CSRF token.
- **Actual result:** Pass — responses returned `403 INVALID_ORIGIN` and
  `403 INVALID_CSRF_TOKEN`.
- **Status:** Pass.
- **Evidence or notes:** Automated test in
  [classrooms.test.js](../backend/test/classrooms.test.js),
  `state-changing classroom requests require trusted origin and session CSRF proof`.
- **Bug/reference, if applicable:** None observed in this test.

### S02-T07 — Validate generated join-code format

- **Requirement being tested:** Slice 02 join-code contract; generated
  codes use the documented fixed-length, ambiguity-reduced alphabet.
- **Test description:** Call the code generator and validate length and
  allowed characters.
- **Preconditions:** Node.js cryptographic random generator is available.
- **Test steps:** Generate one code; assert length is 10 and characters
  match `[A-HJ-NP-Z2-9]`.
- **Expected result:** The generated code matches the exact length and
  alphabet.
- **Actual result:** Pass — both assertions succeeded.
- **Status:** Pass.
- **Evidence or notes:** Automated test in
  [classrooms.test.js](../backend/test/classrooms.test.js),
  `generated join codes use the documented fixed-length alphabet`.
- **Bug/reference, if applicable:** None observed in this test.

### S02-T08 — Retry collisions and avoid reusing the current code

- **Requirement being tested:** Classroom join codes remain unique, and
  regeneration changes the code.
- **Test description:** Feed a deterministic sequence containing a
  duplicate code and the classroom's existing code to the generator.
- **Preconditions:** The test uses an in-memory repository that simulates
  PostgreSQL unique-constraint violations for duplicate codes.
- **Test steps:** Create one classroom; attempt another creation with a
  colliding code followed by a unique code; request regeneration with the
  current code followed by a new code.
- **Expected result:** The service retries the duplicate code, creates
  the next classroom with a unique code, skips the current code during
  regeneration and returns a new code.
- **Actual result:** Pass — creation retried the collision and
  regeneration returned a different code.
- **Status:** Pass.
- **Evidence or notes:** Automated test in
  [classrooms.test.js](../backend/test/classrooms.test.js),
  `retries code collisions and never reuses a classroom’s current code`.
- **Bug/reference, if applicable:** None observed in this test.

### S02 frontend build evidence

- **Run date:** 2026-11-21.
- **Command:** `npm run build:frontend`.
- **Expected result:** Vite builds the React app and emits production
  assets without compilation errors.
- **Actual result:** Pass — Vite `6.4.6` transformed 48 modules and wrote
  `frontend/dist/index.html`, CSS and JavaScript bundles.
- **Status:** Pass for build only; this is not browser or end-to-end UI
  evidence.

### S02 verification limitations

- **PostgreSQL migration and persistence:** Not Run. PostgreSQL was not
  listening on localhost, `psql` was unavailable, and no local
  `backend/.env` database configuration existed. Do not treat the
  in-memory API tests as database integration evidence. The S02 migration
  file has not been applied to PostgreSQL.
- **Full backend suite / S01 regression suite:** Not Run; the existing S01
  suite applies migrations and requires a configured PostgreSQL database.
- **Browser and end-to-end UI checks:** Not Run. The production build
  verifies compilation but does not exercise browser interactions.
- **Dependency installation:** `npm ci --prefix backend` and
  `npm ci --prefix frontend` completed with zero reported vulnerabilities.
- **Static checks:** `node --check` passed for backend source, tests and
  scripts; `git diff --check` passed.
- **Human review and acceptance:** Pending. The Slice 02 work is not
  accepted or integrated until reviewed and verified against PostgreSQL.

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

## S03 — Assignment and Rubric Management

### S03 test run record

- **Run date:** 2026-11-21.
- **Environment:** Windows; Node.js v26.13.1; npm 11.20.0; PostgreSQL 19.0;
  Vite 6.4.6; branch `feature/slice-03-assignment-rubric-management`.
- **Preconditions:** Dependencies installed with `npm ci`; local PostgreSQL
  database `assignment_eval`; migrations 001–003 applied; `backend/.env`
  loaded with `--env-file` (not committed).
- **Commands and results (human-run, after commit `0205a4e`):**
  - `node --env-file=.env --test test/assignments.test.js` —
    **4 passed, 0 failed, 0 skipped**, including the PostgreSQL-backed API
    integration test.
  - `node --test test/classrooms.test.js` (S02 regression) —
    **8 passed, 0 failed, 0 skipped**.
  - `npm run build --prefix frontend` — **passed** (Vite 6.4.6, 48 modules
    transformed).
- **Earlier agent run:** the AI agent's first run reported 3 passed and 1
  skipped (PostgreSQL integration test skipped because `DATABASE_URL` was not
  in its environment); a test-cleanup hang was fixed before the final run.

### S03 automated test cases

| ID | Test | Requirement | Status |
|---|---|---|---|
| S03-T01 | Assignment unit API validates ownership, rubric marks, totals and future deadlines | FR-04, FR-05 | Pass |
| S03-T02 | Assignment service replaces unlocked rubrics and preserves edit-deadline rules | FR-05, FR-06 | Pass |
| S03-T03 | Assignment repository unit test models locked-rubric rejection | FR-06 | Pass |
| S03-T04 | Assignment API integration uses PostgreSQL and cleans its test rows | FR-04–FR-06, NFR-03 | Pass |

### S03 manual browser checks (2026-11-21)

| ID | Check | Requirement | Result |
|---|---|---|---|
| S03-B01 | Teacher creates an assignment with title, description, deadline and rubric | FR-04, FR-05 | Pass |
| S03-B02 | Total marks calculated automatically (10 + 11 = 21; later 7 + 11 = 18) | FR-05 | Pass |
| S03-B03 | Add and remove criteria; replace rubric | FR-05 | Pass |
| S03-B04 | Edit assignment title, description and deadline | FR-04 | Pass |
| S03-B05 | Negative criterion mark rejected | FR-05 | Pass |
| S03-B06 | Blank title rejected | FR-04 | Pass |
| S03-B07 | Student in the classroom sees the assignment, deadline, total marks and rubric criteria with no edit controls; deadline matches the teacher view | FR-04, NFR-03 | Pass (after fix `0205a4e`) |

### S03 issues found during testing

- The agent's first test run hung because test-cleanup callbacks did not
  resolve their server-close promises. Fixed by the agent; tests rerun and
  passing.
- The first UI had no way to add more than one criterion. The agent added
  Add criterion and Remove controls.
- A Student could join a classroom but could not see its assignments because
  the UI had no student view. The agent added a read-only assignments list.
- The student view first showed "No rubric criteria" despite a non-zero
  total, and displayed the deadline in UTC while the teacher form showed
  local time. Both were fixed by the agent (commit `0205a4e`) and re-verified
  in the browser.

### S03 verification limitations

- **Rubric lock after submissions begin** was tested through service and
  repository tests with a simulated `rubric_locked_at` value. It could not be
  exercised in the live application because student submissions (Slice 04)
  do not yet exist.
- **Full backend suite including S01 authentication tests:** Not Run in this
  session.
- **HTTPS cookie behaviour, performance and deployment:** Not Run.
- **Human code review and acceptance:** recorded in `workflow-evidence.md`.

## S04 — Submission Management

### S04 test run record

- **Run date:** 2026-11-22
- **Branch:** `s04-submission-management`
- **Migration result:** `npm run migrate --prefix backend` applied migrations
  001 through 004 successfully.
- **Focused unit and validation command:**
  `npm run test:submissions --prefix backend`
- **Focused result:** 8 passed, 0 failed, 1 PostgreSQL integration test skipped
  when run without `--env-file`.
- **Explicit PostgreSQL command:**
  `cd backend; node --env-file=.env --test test/submissions.test.js`
- **PostgreSQL result:** 9 passed, 0 failed, 0 skipped.
- **S01 explicit command:**
  `cd backend; node --env-file=.env --test test/auth.test.js`
- **S01 result:** 14 passed, 0 failed.
- **S02 explicit command:**
  `cd backend; node --env-file=.env --test test/classrooms.test.js`
- **S02 result:** 8 passed, 0 failed.
- **S03 explicit command:**
  `cd backend; node --env-file=.env --test test/assignments.test.js`
- **S03 result:** 4 passed, 0 failed.
- **Full backend command:** `npm run test:backend`
- **Full backend result:** 33 passed, 0 failed, 2 PostgreSQL integration tests
  skipped in that test invocation.
- **Frontend command:** `npm run build:frontend`
- **Frontend result:** Vite production build passed.

### S04 limitations

- Browser upload/download testing has not been executed.
- Concurrent HTTP upload testing has not been added.
- Membership removal versus upload race testing is implemented in the
  locking design but was not separately executed.
- No Gemini or AI evaluation behavior was implemented or tested.

### S04 audit fixes verification

- **Audit-fix date:** 2026-11-22.
- Public submission responses now use a DTO that excludes `storageKey`,
  `sha256`, `studentId`, and `createdAt`.
- Latest-submission, teacher-roster and download eligibility now join the
  effective assignment deadline.
- Superseded submissions are rejected for direct download and receipt access.
- Download streaming now performs asynchronous file statting and stream error
  handling instead of `existsSync()` plus an unhandled stream.
- Receipt metadata retrieval is separated from original-file existence.
- Upload authorization now occurs before file-format validation.
- Transaction catch cleanup reconciles `storage_key` before removing a file.
- DOCX validation now verifies central-directory entries, CRC values,
  local-header names and required Office XML entries.
- Startup reconciliation failures close the database pool and fail startup.

### S04 audit-fix test run

- **Focused result:** 8 passed, 0 failed, 1 PostgreSQL integration test skipped
  when run without `DATABASE_URL`.
- **Explicit PostgreSQL workflow:** 9 passed, 0 failed, 0 skipped.
- The PostgreSQL workflow test exercises:
  - Real Express multipart upload
  - Public DTO fields
  - Rubric locking
  - Resubmission/superseding
  - Invalid resubmission preservation
  - Deadline eligibility
  - Student and teacher download
  - Unauthorized download
  - Superseded download rejection
  - Receipt when the original file is missing
  - Missing-file download error
  - Oversized multipart route
  - Teacher and non-member upload rejection
- **Full backend result:** 33 passed, 0 failed, 2 PostgreSQL integration tests
  skipped in the no-`--env-file` full-suite invocation.
- **S01 result:** 14 passed, 0 failed.
- **S02 result:** 8 passed, 0 failed.
- **S03 result:** 4 passed, 0 failed.
- **Frontend build:** passed.
- **Backend dependency audit:** 0 vulnerabilities.

## Classroom joining origin regression

- **Run date:** 2026-11-22.
- **Root cause:** The trusted-origin validator compared the request Origin
  against only `FRONTEND_ORIGIN`. Browsers opening Vite through
  `127.0.0.1:5173` while the environment configured `localhost:5173` could
  send a valid authenticated Student join request with a different but
  equivalent local Origin.
- **Fix verification:** A real HTTP reproduction logged in a temporary
  Teacher and Student, created a classroom, joined from
  `http://127.0.0.1:5173`, and verified duplicate joining:
  - Student login: 200
  - Classroom create: 201
  - Valid join: 200
  - Duplicate join: 409 `ALREADY_CLASSROOM_MEMBER`
- **Classroom suite:** 8 passed, 0 failed.
- **Authentication suite:** 15 passed, 0 failed.
- **Full backend suite:** 34 passed, 0 failed, 2 PostgreSQL integration tests
  skipped in the no-`--env-file` invocation.
- **Frontend production build:** passed.

## S05 — AI-Assisted Evaluation

### S05 test run record

- **Run date:** 2026-11-22.
- **Branch:** `s05-ai-evaluation`, based on `origin/main` at `aed0104`;
  implementation commit `9d7c335`.
- **Migration command:** `npm --prefix backend run migrate` — migrations
  001–005 applied successfully, including `005_create_s05_evaluations.sql`.
- **Focused S05 command:** `npm --prefix backend run test:evaluations:postgres`
  — 15 passed, 0 failed, 0 skipped. The suite uses synthetic documents and
  mocked Gemini/provider responses; automated tests make no live Gemini
  request.
- **S04 PostgreSQL regression command:**
  `npm --prefix backend run test:submissions:postgres` — 9 passed, 0 failed,
  0 skipped.
- **Full backend command:** From `backend`, run
  `node --env-file=.env --test --test-concurrency=1` — 51 passed, 0 failed,
  0 skipped. This includes the PostgreSQL-backed S01–S05 integration tests.
- **Database precondition:** Local PostgreSQL was configured and migrations
  001–005 were applied. The test run used the local `.env`; credentials and
  student content are intentionally not recorded here.
- **Database workflow coverage:** An accepted submission enqueues a job
  through the S04 transaction; the worker cannot claim it before the
  deadline; a superseded job cannot persist; duplicate completion does not
  create a second evaluation; an expired lease is reclaimed; the latest
  submission is evaluated; evaluation and criterion rows persist with a
  server-calculated total; teacher status output excludes marks.

### S05 automated test cases

- **S05-T01 — Successful local extraction**
  - **Requirement:** Extract supported PDF, DOC and DOCX text locally
    before the AI adapter is called.
  - **Steps:** Run focused extraction tests using generated PDF and DOCX
    documents; verify DOC parser dispatch through an injected parser.
  - **Expected:** Extracted text is returned without sending document bytes
    to the provider.
  - **Actual:** Pass — PDF and DOCX text extraction and DOC parser dispatch
    passed.
  - **Evidence:** `backend/test/evaluations.test.js`. The DOC test uses a
    parser stub; no representative legacy DOC binary fixture was available.
- **S05-T02 — Unreadable and invalid content**
  - **Requirement:** Unreadable documents and empty, unsupported or
    over-limit extracted content fail visibly without producing marks.
  - **Steps:** Exercise malformed PDF and DOC data, empty extracted text
    and text exceeding the configured limit.
  - **Expected:** Each invalid input is rejected with a defined failure;
    no evaluation result is persisted.
  - **Actual:** Pass — all tested invalid inputs were rejected explicitly.
- **S05-T03 — Criterion marks and total**
  - **Requirement:** Every rubric criterion has a valid mark and
    explanation; marks do not exceed criterion maxima; total is calculated
    by the server.
  - **Steps:** Validate a complete valid result and invalid cases including
    out-of-range, duplicate, missing, malformed and over-precision values.
  - **Expected:** Valid criterion marks are accepted and summed exactly;
    invalid output is rejected before persistence.
  - **Actual:** Pass — valid totals matched the server-calculated sum;
    invalid cases were rejected.
- **S05-T04 — AI response validation and provider errors**
  - **Requirement:** Provider failures and malformed AI output never
    silently become marks.
  - **Steps:** Mock Gemini HTTP 503, 400 and 404 responses and invalid AI
    output. Verify the transient error retry path and permanent
    needs-attention path.
  - **Expected:** Transient errors are retried within policy; permanent
    errors and invalid output become `needs_attention` with no saved marks.
  - **Actual:** Pass — HTTP 404 maps to `AI_MODEL_NOT_FOUND`; the tested
    permanent and invalid-response paths persisted no marks.
- **S05-T05 — Extraction/provider failure handling**
  - **Requirement:** Unreadable stored files and exhausted provider retries
    are surfaced for teacher attention.
  - **Steps:** Run worker tests with inaccessible file content and
    exhausted transient failures.
  - **Expected:** Jobs reach a visible failure state and no evaluation
    result is written.
  - **Actual:** Pass — failures were surfaced and no marks were saved.
- **S05-T06 — Restart recovery and duplicate completion**
  - **Requirement:** Interrupted work is recoverable and completing one job
    twice cannot create duplicate evaluations.
  - **Steps:** Simulate expired worker leases and repeated completion using
    unit and PostgreSQL integration tests.
  - **Expected:** Expired leases can be reclaimed; live leases are not
    reset; duplicate completion remains idempotent.
  - **Actual:** Pass — expired-lease recovery and duplicate-completion
    checks passed. This simulates recovery at the database/job level; no
    forced operating-system process termination test was run.
- **S05-T07 — Deadline and latest-submission protection**
  - **Requirement:** Do not evaluate before the deadline or allow an old
    submission's delayed job to overwrite a newer accepted submission.
  - **Steps:** Verify pre-deadline claim rejection, supersede an earlier
    submission, attempt stale completion, and process the latest
    submission.
  - **Expected:** Early and stale work cannot persist; only the latest
    eligible submission is evaluated.
  - **Actual:** Pass — PostgreSQL tests confirmed deadline gating,
    supersession and latest-version selection using deterministic
    timestamps.
- **S05-T08 — Persistence and teacher-only status**
  - **Requirement:** Save evaluation and criterion details in PostgreSQL
    and expose status only to the owning teacher without exposing AI marks.
  - **Steps:** Persist a valid evaluation, verify criterion rows and the
    server-calculated total, and exercise owner, other-teacher and
    student access.
  - **Expected:** Data persists consistently; only the owning teacher can
    read status; the status response contains no marks or explanations.
  - **Actual:** Pass — persistence and authorization tests passed; the
    response excludes AI marks.

### S05 manual local smoke test

- **Evidence source:** The requester supplied a browser-console screenshot
  from the local application on 2026-11-22. No screenshot, student
  identifier, email or submission text is copied into this document.
- **Preconditions:** Signed-in teacher session, running backend and
  frontend, configured Gemini key/model, and an eligible accepted
  submission whose assignment deadline had passed.
- **Steps:** From the signed-in application, request
  `GET /api/classrooms/:classroomId/assignments/:assignmentId/evaluations`
  with the applicable IDs.
- **Expected:** HTTP 200 and an evaluation status; a successful job reports
  `ready_for_review`. This endpoint intentionally does not return marks.
- **Actual:** Pass as reported by the requester — HTTP 200,
  `ready_for_review`, `errorCode: null`. This is a user-provided smoke-test
  result, not a separately captured run by the assistant.
- **Interpretation:** The status indicates the local job completed and a
  suggestion was available for teacher review. Criterion-level correctness
  and total calculation are verified separately by the automated
  PostgreSQL tests. The status endpoint does not expose the suggested
  marks.
- **Configuration iteration:** The initial local provider request returned
  HTTP 404 with `gemini-2.5-flash`. The configured model was changed to
  `gemini-3.5-flash-lite`; the requester then supplied the successful
  status response. The actual API key and local `.env` values are not
  included in repository evidence.
- **Privacy note:** The screenshot evidence establishes the returned
  status only; it does not establish whether the submitted document was
  synthetic. Confirm the test data was authorized before any further live
  provider requests. Google's Gemini Free tier terms indicate submitted
  content may be used to improve its products.

### S05 limitations and review status

- No representative legacy `.doc` binary, OCR, load/performance test or
  complete evaluation UI workflow was run. Teacher review/editing belongs
  to S06 and is intentionally outside S05.
- Automated Gemini tests use mocks. The browser smoke result above is
  requester-provided; the assistant did not independently repeat a live
  provider call.
- No teammate human review or merge approval is recorded. Keep the slice
  on `s05-ai-evaluation` pending review.

## S06 — Teacher Review

### S06 test run record

- **Run date:** 2026-11-22.
- **Branch:** `s06-teacher-review`. Commits: `86736c8` (Stage A: migration,
  repository, service), `83f3637` (Stage B: routes, roster, API tests),
  `67c78bc` (Stage C: review UI), `df765f3` (validation messages).
- **Migration:** `npm --prefix backend run migrate` applied migrations
  001–006, including `006_create_s06_final_results.sql`.
- **Full backend command:** From `backend`, run
  `node --env-file=.env --test --test-concurrency=1`.
  - After Stage A: 57 passed, 0 failed, 0 skipped.
  - After Stage B: 60 passed, 0 failed, 0 skipped, including the PostgreSQL
    API and concurrency tests. S01–S05 regression tests are included.
  - Final re-run after merging `main`: 60 passed, 0 failed, 0 skipped.
- **Frontend build:** `npm run build --prefix frontend` passed (49 modules
  transformed, built in 1.33 s) after Stage C. It was run again after the
  validation fix.
- **Database precondition:** Local PostgreSQL with migrations 001–006. The
  runs used the local `.env`; credentials and student content are not
  recorded. Automated tests make no live Gemini request.
- **Note on skipped tests:** An agent run without `DATABASE_URL` skipped the
  PostgreSQL tests (53 passed, 7 skipped). That result proves nothing about
  those tests, so only runs made with `--env-file=.env` are counted as
  evidence.

### S06 automated test cases

The S06 tests are in `backend/test/s06Review.test.js` (repository and
service) and `backend/test/s06ReviewApi.test.js` (API and concurrency). Each
test below is a single `test()` block that asserts several behaviours. The
PostgreSQL-backed tests ran against the local database with migrations
001–006 applied.

- **S06-T01 — Migration 006 is registered and keys final results by
  submission**
  - **Test:** `migration 006 is registered and keys final results by submission`
  - **Requirement:** `final_results` has one row per submission and is
    separate from the AI tables.
  - **Actual:** Pass.
- **S06-T02 — Exact decimal mark validation**
  - **Test:** `accepts exact decimal strings and rejects invalid mark
    representations`
  - **Requirement:** Marks are exact decimal strings with at most two decimal
    places; floats, exponents, signs and spaces are rejected.
  - **Actual:** Pass.
- **S06-T03 — Save validation (service)**
  - **Test:** `saveReview validates decimal marks, limits and exact rubric
    coverage`
  - **Requirement:** Marks above a criterion maximum, malformed marks and a
    wrong criterion set are rejected before saving.
  - **Actual:** Pass.
- **S06-T04 — Complete validation (service)**
  - **Test:** `completeReview rejects stale submissions and missing saved marks`
  - **Requirement:** A stale submission and a review without saved marks for
    every criterion cannot be completed.
  - **Actual:** Pass.
- **S06-T05 — Review ownership (service)**
  - **Test:** `review ownership rejects other teachers and Students`
  - **Actual:** Pass.
- **S06-T06 — PostgreSQL repository behaviour**
  - **Test:** `PostgreSQL review repository saves, completes, resets, preserves
    AI data and manually grades attention cases`
  - **Requirement:** Saving and completing a review persist marks and a
    database-calculated total; editing after completion resets `reviewed`;
    AI suggestion and explanation rows are unchanged; a `needs_attention`
    submission can be graded manually.
  - **Actual:** Pass (PostgreSQL). This test also exposed the timestamp
    precision bug described below.
- - **S06-T07 — API access, saving and roster completion**
  - **Test:** `S06 evaluation API enforces access, saves reviews and reports
    roster completion`
  - **Requirement:** Review routes are restricted to the owning teacher and
    protected by Origin and CSRF checks, and the roster reports completion
    correctly.
  - **Verified assertions:** An unauthenticated request returns 401; a Student
    returns 403 on the review and roster routes; a foreign teacher returns
    404 on both; denied Student writes create no `final_results` row. A write
    request from an untrusted Origin returns 403 `INVALID_ORIGIN`, and a
    missing or invalid CSRF token returns 403 `INVALID_CSRF_TOKEN`.
    Completing a review without saved marks returns 409 `REVIEW_INCOMPLETE`.
    After a resubmission, both save and complete for the old submission
    return 409 `SUBMISSION_SUPERSEDED`. `allSubmittedReviewed` is false for an
    empty roster and before review, and true once every submitted student is
    reviewed.
  - **Actual:** Pass (PostgreSQL).
- **S06-T08 — Simultaneous saves**
  - **Test:** `simultaneous API saves are atomic and leave one exact final
    result`
  - **Requirement:** Two simultaneous saves for one submission end with exactly
    one row whose criterion marks equal one complete payload, never a mix, and
    a total equal to the sum of its criteria.
  - **Actual:** Pass (PostgreSQL).
- **S06-T09 — Save racing a resubmission**
  - **Test:** `a save racing a resubmission cannot complete a stale review`
  - **Requirement:** Either the save succeeds before supersession or it returns
    409 `SUBMISSION_SUPERSEDED`; a stale submission is never left reviewed.
  - **Actual:** Pass (PostgreSQL). The assertion accepts either outcome, so it
    does not prove the two requests overlapped; the deterministic
    resubmit-then-complete case in T07 covers the stale path.
- **Coverage note:** The behaviour lists for T06 and T07 follow the Stage A and
  Stage B test briefs and the agent's reported coverage. Read the test bodies
  to confirm that each behaviour has its own assertion before submission.


### S06 issues found during testing and review

1. **Locking bug (code review):** `completeReview` used `FOR UPDATE OF fr, frc`
   over a LEFT JOIN, which PostgreSQL rejects, so every call would have
   failed with a 500. Fixed by locking `final_results` separately and reading
   the criteria in a second query.
2. **Wrong error code:** a non-reviewable status returned
   `SUBMISSION_SUPERSEDED` instead of `REVIEW_NOT_AVAILABLE`. Fixed.
3. **Rubric mismatch returned 500:** now 409 `REVIEW_CRITERIA_CHANGED`, with
   criterion count, IDs and mark bounds re-checked inside the transaction.
4. **Total source:** the save response used a JavaScript total; it now returns
   the database SUM.
5. **S05 status values:** eligibility checks were verified against migration
   005 and `listAssignmentStatuses`.
6. **Timestamp precision (found only by the real-database test):** PostgreSQL
   timestamps carry microseconds but node-postgres rounds them to
   milliseconds, so a submission could look newer than itself and be rejected
   as stale. The comparison was moved into SQL. The mocked tests could not
   detect this.
7. **Route authentication (Stage B review):** `router.use(requireAuthentication)`
   on a router mounted at `/api/classrooms` would turn unknown URLs into 401.
   Authentication was moved onto each route.
8. **Silent validation (browser check):** the first UI version disabled Save
   for invalid marks without explaining why. Field-level messages were added
   (commit `df765f3`).

### S06 manual browser check (2026-11-22)

- **Evidence source:** Manual checks performed by the requester on the local
  application, with screenshots kept locally. No student email or submission
  text is recorded here.
- **Preconditions:** Signed-in Teacher and Student accounts, backend and
  frontend running locally, one submitted PDF. The local evaluation job was set
  to `needs_attention` with a direct local database update to exercise manual
  grading, because no completed AI evaluation was available.
- **Results:**
  - **Roster:** the row showed the label **Error / Needs attention**, a Pending
    badge and the summary "Review pending for submitted students". Pass.
  - **Manual grading mode:** the form showed the maximum per criterion, an
    editable final mark and no AI suggestion or explanation fields. Pass.
  - **Save:** valid marks saved and the total shown came from the server
    (20.00 for 10 + 10, later 15.00 for 7 + 8). Pass.
  - **Mark as reviewed:** the row changed to **Reviewed**, the summary changed
    to "All submitted students reviewed" and the button then read "Already
    reviewed". Pass.
  - **Edit after review:** changing a mark on a Reviewed review showed the
    notice "These changes are not saved. Saving them will clear the Reviewed
    state; mark the review as reviewed again afterward." After saving and
    marking it reviewed again, the row showed Reviewed. Pass.
  - **Invalid marks:** `abc`, `-0` and `9.999` showed "Enter a non-negative
    decimal with at most two decimal places."; `12` showed "Mark cannot exceed
    10." Each input had a red border. Save stayed disabled, the typed values
    were kept and the saved total did not change. Pass (after the validation
    fix in `df765f3`; the first run blocked saving without a message).
  - **Student view:** the Student saw the assignment, rubric maximums, their
    latest submission and the receipt download. No AI marks, final marks,
    review status or review controls appeared. Pass.


### S06 limitations and review status

- **Not run in the browser:** the "Use AI suggestion" buttons (no completed AI
  evaluation locally; the repository tests cover reading suggestions),
  resubmission while a review is open, and a second teacher account. The last
  two are covered by automated tests only. A mark above the maximum was
  checked in the browser with `12`.
- The `needs_attention` state was produced by a direct local database update,
  not by a real failed AI run.
- No frontend component tests, no load or performance test.
- Client-side validation messages are a convenience; backend validation is the
  authoritative control and is covered by automated tests.
- Student visibility of marks and review status is out of scope and belongs to
  S07.
- No teammate review or merge approval is recorded. Keep the slice on
  `s06-teacher-review` pending review.

## S07 — Final Results and Release

### S07 test run record

- **Run date:** 2026-11-23.
- **Branch:** `s07-Final-Results-and-Release`, based on merged S06 at
  `150109b`.
- **Migration command:** `npm run migrate` — migrations 001–007 applied
  successfully, including `007_create_s07_result_releases.sql`.
- **Focused S06/S07 command:** From `backend`, run
  `node --env-file=.env --test --test-concurrency=1 test/s06Review.test.js test/s06ReviewApi.test.js`
  — 10 passed, 0 failed, 0 skipped after the final S07 assertions.
- **Full backend command:** From `backend`, run
  `node --env-file=.env --test --test-concurrency=1` — 61 passed, 0 failed,
  0 skipped. The full run includes PostgreSQL integration tests for S01–S07.
- **Frontend build:** `npm run build:frontend` passed; Vite transformed 49
  modules and produced the production bundle.
- **Database precondition:** Local PostgreSQL configured through the local
  `.env`; migrations 001–007 applied. Credentials and student content are
  intentionally not recorded.

### S07 automated test cases

The S07 release scenario is an additional PostgreSQL-backed API test in
`backend/test/s06ReviewApi.test.js`. It uses generated test users, an
assignment/rubric, synthetic submissions, mocked evaluation rows and
disposable local database records.

- **S07-T01 — No-submission assignment**
  - **Requirement:** No submissions is a distinct state and requires no
    result-confirmation action.
  - **Expected:** Teacher status reports `noSubmissions`; release is rejected
    with `NO_SUBMISSIONS`.
  - **Actual:** Pass.
- **S07-T02 — Deadline and locked rubric gates**
  - **Requirement:** Do not release before the assignment deadline or with
    an unlocked rubric.
  - **Expected:** Release returns `DEADLINE_NOT_PASSED` or
    `RUBRIC_NOT_LOCKED` as applicable.
  - **Actual:** Pass; both rejection cases were exercised in PostgreSQL.
- **S07-T03 — All-submitted-students review gate**
  - **Requirement:** Every latest eligible submission must have complete
    saved final marks and be marked reviewed before release; a manually
    graded `needs_attention` submission can be resolved.
  - **Expected:** Incomplete reviews block release; completion of all
    submitted students enables it, while a student with no submission does
    not block it.
  - **Actual:** Pass.
- **S07-T04 — Removed-member submission remains reviewable**
  - **Requirement:** Removing membership must not silently omit an existing
    submitted record from the teacher's review roster or release gate.
  - **Expected:** A student with an eligible submission remains in the
    teacher roster after membership removal.
  - **Actual:** Pass.
- **S07-T05 — Authorization and CSRF**
  - **Requirement:** Teacher release/readiness is owner-only; students cannot
    access teacher release operations; release POST requires trusted Origin
    and CSRF; student result access requires a student session.
  - **Expected:** Foreign teacher gets 404, Student gets 403, unauthenticated
    student request gets 401, and invalid Origin/missing CSRF are rejected.
  - **Actual:** Pass.
- **S07-T06 — Atomic and idempotent release**
  - **Requirement:** Concurrent/repeated confirmation creates a single
    durable assignment release.
  - **Expected:** Both concurrent valid requests return the released state,
    backed by exactly one release row.
  - **Actual:** Pass (PostgreSQL).
- **S07-T07 — Student visibility and no-submission zero**
  - **Requirement:** Do not return marks before release; after release show
    only the requesting student's final marks and criterion breakdown;
    students with no submission receive zero.
  - **Expected:** Before release response is `{ "released": false }`; after
    release only final marks are returned, never AI suggestions,
    explanations, review state or error metadata; missing work is
    `0.00 / assignment maximum`.
  - **Actual:** Pass. The test asserts the response contains no
    `suggestedMark`, `explanation`, `reviewed` or `errorCode` fields.
- **S07-T08 — Post-release mark update**
  - **Requirement:** Teacher edits replace the current final mark without
    grade history and subsequent student result reads show the updated value
    while release remains active.
  - **Expected:** A saved post-release edit changes the student's returned
    final total; the assignment stays released.
  - **Actual:** Pass (PostgreSQL).

### S07 limitations and review status

- The frontend production build passed, but no interactive browser test of
  the S07 teacher release button or student result panel has been performed.
- No CSV export was added; the S07 plan scope is result confirmation and
  student result visibility. PRD FR-21 export remains a separately scoped
  follow-up.
- NFR-02 performance testing (30 submissions within 30 minutes) was not run.
- No teammate human review or merge approval is recorded. Keep the S07 work
  on `s07-Final-Results-and-Release` pending review.

## S08 — Integration and final quality (2026-11-23)

- **Environment:** Linux; Node.js v22.23.5; PostgreSQL 16.15 (throwaway local
  instance); Google Chrome headless for the browser run. Executed by the AI
  agent; no human-run results are included in this section.
- **Dependencies:** `npm ci` in `backend` and `frontend` completed from the
  lockfiles with zero reported vulnerabilities.
- **Migrations:** `npm run migrate` applied 001–008 to an empty database and
  again without error.
- **Full backend command:** `npm run test:backend` — **71 passed, 0 failed,
  0 skipped** on the freshly migrated database (61 earlier tests plus 10 in
  `test/s08Workflow.test.js`).
- **No-database subset:** `npm run test:backend:unit` — 44 passed, 0 failed,
  12 skipped. Skipped tests are database-backed and are not evidence.
- **Missing configuration:** `npm run test:backend` with no environment
  exits with status 1 and an explanatory message.
- **Frontend build:** `npm run build:frontend` passed (49 modules).
- **Browser run (scripted, headless):** teacher and student flows against
  the backend serving `frontend/dist`; all steps passed with no page errors.
  The only console error was the expected 409 for a refused deadline edit.
- **Baseline before S08 changes:** after `npm ci`, the unchanged code passed
  61 of 61; with the stale install delivered in the audit archive it passed
  59 of 61.

### S08 test cases

| ID | Scenario | Result |
|---|---|---|
| S08-E01 | Complete workflow through real `app.js`: registration to student result, with template, CSV, retry and authorisation checks | Pass |
| S08-E02 | Deadline: free before submissions; earlier date refused after submissions; any change refused after the deadline; any change refused after release | Pass |
| S08-E03 | Released mark unchanged by refused deadline edits; inconsistent legacy state returns `resultPending`, not HTTP 500 | Pass |
| S08-E04 | No submissions: student sees zero after the deadline; release still answers `NO_SUBMISSIONS` | Pass |
| S08-E05 | Rate-limited provider: job re-queued about 30 s later; permanent failure then teacher retry then success; one evaluation per submission | Pass |
| S08-E06 | Login throttling: sixth attempt 429 with `Retry-After`; other accounts unaffected; unknown and wrong-password responses identical | Pass |
| S08-E07 | Production cookie: none with `TRUST_PROXY_HOPS=0`; Secure, HttpOnly, SameSite=Lax with `1` | Pass |
| S08-U01–U06 | Retry delays, Gemini 429 parsing, prompt rules and retryable precision error, extraction logging and dependency check, CSV and filename encoding, filename validation | Pass |

### S08 measurements

See `S08_ENGINEERING_AUDIT.md` section 6. The 30-submission run used a mock
provider with a fixed 3 s delay; it is not a Gemini measurement.

### S08 limitations

- No live Gemini call was made; no API key was available.
- NFR-02 against the real provider: Not Run.
- Real HTTPS host: Not Run.
- Real legacy `.doc` file: Not Run.
- The filename a desktop browser saves for a non-ASCII download: Not Run
  (headless Chrome replaces such names).
- Human browser walkthrough and human review: Pending.

