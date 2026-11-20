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

All cases below are proposed and have **Not Run** status. Refine any
environment-specific preconditions and steps before execution.

### S01-T01 — Teacher registration with valid details

- **Requirement being tested:** FR-01 — Authentication and roles.
- **Test description:** Register a teacher with valid details.
- **Preconditions:** Registration flow is available; test email is unused.
- **Test steps:** Submit valid teacher registration details.
- **Expected result:** Registration succeeds and the account has the teacher
  role.
- **Actual result:** Not Run.
- **Status:** Not Run.
- **Evidence or notes:** TBD.
- **Bug/reference, if applicable:** TBD.

### S01-T02 — Student registration with valid details

- **Requirement being tested:** FR-01 — Authentication and roles.
- **Test description:** Register a student with valid details.
- **Preconditions:** Registration flow is available; test email is unused.
- **Test steps:** Submit valid student registration details.
- **Expected result:** Registration succeeds and the account has the student
  role.
- **Actual result:** Not Run.
- **Status:** Not Run.
- **Evidence or notes:** TBD.
- **Bug/reference, if applicable:** TBD.

### S01-T03 — Registration using an already registered email

- **Requirement being tested:** FR-01 — Authentication and roles.
- **Test description:** Attempt registration with an email already in use.
- **Preconditions:** An account with the test email exists.
- **Test steps:** Submit another registration using that email.
- **Expected result:** Registration is rejected; no duplicate account is
  created.
- **Actual result:** Not Run.
- **Status:** Not Run.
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
- **Actual result:** Not Run.
- **Status:** Not Run.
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
- **Actual result:** Not Run.
- **Status:** Not Run.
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
- **Actual result:** Not Run.
- **Status:** Not Run.
- **Evidence or notes:** TBD.
- **Bug/reference, if applicable:** TBD.

### S01-T07 — Login with incorrect password

- **Requirement being tested:** FR-01 — Authentication and roles.
- **Test description:** Attempt login with an incorrect password.
- **Preconditions:** A test account exists.
- **Test steps:** Submit the account's email and an incorrect password.
- **Expected result:** Login is rejected and no authenticated session is
  established.
- **Actual result:** Not Run.
- **Status:** Not Run.
- **Evidence or notes:** TBD.
- **Bug/reference, if applicable:** TBD.

### S01-T08 — Verify role-appropriate access

- **Requirement being tested:** FR-01 — Authentication and roles.
- **Test description:** Verify teacher and student accounts receive only
  their role-appropriate access.
- **Preconditions:** Teacher and student test accounts exist.
- **Test steps:** Authenticate as each role and request role-protected
  resources.
- **Expected result:** Each account receives only the access permitted for
  its stored role.
- **Actual result:** Not Run.
- **Status:** Not Run.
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
- **Actual result:** Not Run.
- **Status:** Not Run.
- **Evidence or notes:** TBD.
- **Bug/reference, if applicable:** TBD.

### S01-T10 — Logout successfully

- **Requirement being tested:** FR-01 — Authentication and roles.
- **Test description:** Log out an authenticated test account.
- **Preconditions:** An authenticated session exists.
- **Test steps:** Submit the logout request.
- **Expected result:** Logout succeeds and the session is ended.
- **Actual result:** Not Run.
- **Status:** Not Run.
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
- **Actual result:** Not Run.
- **Status:** Not Run.
- **Evidence or notes:** TBD.
- **Bug/reference, if applicable:** TBD.
