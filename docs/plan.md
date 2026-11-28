# Development Plan

**Project:** AI-Assisted Rubric-Based Assignment Evaluation System  
**Plan version:** v15

**Position:** Final submission state. S01–S08 are implemented, committed
and integrated on `main` (head `2738742`). S08 was committed as `062d80f`
on 2026-11-24. The full backend suite passes 71 of 71 against PostgreSQL
and the frontend production build passes. Open items are listed in
section E.

This is the living development plan. Statuses describe actual progress; a
slice is not complete until implementation, verification and human review
have all taken place. Initial acceptance criteria and dependencies are
provisional and may be refined as implementation reveals new information.

## A. Project overview

### Problem statement

Manual evaluation of student assignments takes significant teacher time.
The project aims to assist teachers with rubric-based, criterion-level AI
suggestions while leaving review, final marks and results release under
teacher control.

### Main objective

Deliver a beginner-friendly, low-cost system in which teachers manage
assignments and rubrics, students submit work, and teachers review AI
suggestions before releasing final results.

### Approved architecture and technology stack

- **Architecture:** Layered Monolith.
- **Frontend:** React, React Router, JavaScript, Vite and plain CSS.
- **Backend:** Node.js and Express 5.
- **Database:** PostgreSQL.
- **API:** REST.
- **Authentication:** Server-side sessions with password hashing.
- **AI:** Provider-independent AI Adapter, initially Gemini's free API tier.
- **Background processing:** Database-backed job tracking and processing
  within the backend process.
- **Files:** Private local filesystem storage; file metadata in PostgreSQL.
- **Document extraction:** Local text extraction before sending extracted
  text and rubric information to the AI service.

Keep the solution feasible for a university semester project. Do not add
Redis, RabbitMQ, microservices, paid infrastructure or unnecessary
dependencies without an approved change to project constraints.

## B. Development approach

We will use **vertical-slice development**. Each slice should deliver a
small, complete piece of functionality across the frontend, backend,
database and relevant integrations. We will not build the entire frontend
first, then the entire backend, then the database.

For each slice, the team will use this AI-native workflow:

1. Select a vertical slice.
2. Load relevant project context.
3. Refine requirements and acceptance criteria.
4. Define tests.
5. Decide whether the AI workflow is HITL (human-in-the-loop) or AFK
   (away-from-keyboard/autonomous execution within an agreed scope).
6. Ask AI to implement the slice.
7. Run tests and inspect the implementation.
8. A human reviewer chooses **Accept**, **Revise** or **Reject**, with
   reasoning recorded.
9. Integrate accepted changes.
10. Update documentation and preserve workflow and testing evidence.

The workflow mode must be selected for each slice before implementation.
Regardless of mode, implementation is not accepted without human review.
Record the selected mode and rationale in [workflow-evidence.md](./workflow-evidence.md).

## C. Planned development slices

These are initial planned slices and may be refined when implementation
reveals necessary changes.

| ID | Slice | Main outcome | Current status |
|---|---|---|---|
| S01 | Registration and Login | Users can register, log in, access role-appropriate pages and log out. | Complete; on `main` |
| S02 | Classroom Management | Teachers manage classrooms and students join through classroom codes. | Complete; on `main`; PostgreSQL verification covered by later full-suite runs |
| S03 | Assignment and Rubric Management | Teachers create assignments, define rubrics and manage assignment details. | Complete; accepted; merged to `main` (PR #1) |
| S04 | Submission Management | Students submit and resubmit supported documents; teachers view and download submissions. | Complete; audit fixes applied; merged to `main` |
| S05 | AI Evaluation Pipeline | Selected submissions are extracted locally, evaluated against locked rubrics, and persisted for teacher review. | Complete; on `main`; provider covered by mocks plus one live smoke test |
| S06 | Teacher Review | Teachers inspect AI suggestions, explanations and edit marks. | Complete; accepted stage by stage; merged to `main` (PR #2) |
| S07 | Final Results and Release | Teachers confirm results and students access released marks. | Complete; on `main` |
| S08 | Integration and Final Quality | Complete integration, error handling, testing, documentation and deployment preparation; rubric templates and CSV export. | Complete; committed (`062d80f`) and on `main` |

## D. Slice tracking

The criteria below distinguish planned work from implemented and verified
behavior. Member assignments for unstarted slices remain **TBD** until
confirmed by the group.

### S01 — Registration and Login

- **Objective:** Provide secure Teacher and Student registration, login and
  logout using server-side sessions, with backend-enforced role
  authorization and role-appropriate frontend access.
- **Responsible member:** Muhammad Faiq Haider.
- **Acceptance criteria (confirmed S01 baseline):**
  1. A user can register as Teacher.
  2. A user can register as Student.
  3. The backend validates all required registration and login fields.
  4. Registration with an already registered email is rejected.
  5. Roles other than Teacher and Student are rejected.
  6. During registration, `role` is treated as an untrusted requested
     account type, strictly validated as Teacher or Student, and assigned
     and stored by the backend. For subsequent authentication and
     authorization, the backend uses the authenticated account and stored
     role, never client-supplied user IDs or role claims.
  7. Passwords are hashed before database storage.
  8. Passwords and password hashes are never returned in API responses.
  9. Valid credentials establish an authenticated server-side session.
  10. Invalid credentials are rejected without establishing an
      authenticated session.
  11. The session identifier is regenerated after successful login.
  12. Sessions use the approved PostgreSQL-backed session store.
  13. Session cookies are HTTP-only, use SameSite=Lax for the intended
      same-site deployment, and are Secure under HTTPS.
  14. CSRF protection uses a session-associated token returned after login
      and by `/api/auth/me`; the frontend sends it in `X-CSRF-Token` for
      authenticated state-changing requests.
  15. The state-changing authentication endpoints `POST /api/auth/register`,
      `POST /api/auth/login` and `POST /api/auth/logout` validate the request
      origin against the trusted-origin policy. Read-only
      `GET /api/auth/me` does not require an Origin header.
  16. Unauthenticated requests to protected backend endpoints are rejected.
  17. The backend enforces Teacher and Student permissions using the stored
      role, not role or user-ID claims supplied with a request.
  18. After authentication or session restoration, the frontend directs
      users to role-appropriate pages.
  19. Frontend route guards are usability controls and are not treated as
      security controls.
  20. Logout destroys the server-side session.
  21. Reusing the pre-logout session does not grant access.
- **Confirmed S01 API contract:** These endpoints follow ADR-004 and the
  confirmed S01 decisions. Use JSON request/response bodies; session cookies
  are set or cleared in response headers. Responses never expose passwords,
  password hashes, session IDs or session secrets. The session cookie is
  HTTP-only, uses SameSite=Lax for the intended same-site deployment, and
  is Secure under HTTPS. Validate trusted origins on the state-changing
  authentication endpoints `POST /api/auth/register`,
  `POST /api/auth/login` and `POST /api/auth/logout`; read-only
  `GET /api/auth/me` does not require an Origin header. Endpoint behavior
  and required fields are confirmed; status codes below are proposed
  conventions, and the error-body shape remains to be finalized.
  - `POST /api/auth/register` — Public; creates a Teacher or Student
    account. Request fields: `email`, `password`, and `role` (`Teacher` or
    `Student`); the backend validates the role and does not accept `userId`.
    Success: `201` with
    `{ "user": { "id": "...", "email": "...", "role": "Student" } }`.
    Registration does not log the user in. Failures: `400` for
    missing/invalid fields or role, `409` for duplicate email, `403` for an
    invalid origin, and a generic server error for an unexpected failure.
  - `POST /api/auth/login` — Public; verifies credentials and creates an
    authenticated session. Request fields: `email`, `password`. On success,
    regenerate the session ID and return `200` with the safe `user` object
    and a session-associated `csrfToken`; set the session cookie in response
    headers. Do not return the session ID in JSON. Failures: `400` for
    malformed/missing fields, `401` for invalid credentials, `403` for an
    invalid origin, and a generic server error if session creation fails.
  - `GET /api/auth/me` — Requires a valid authenticated session and has no
    request body. It restores authentication state after a frontend refresh.
    Return `200` with the safe `user` object and session-associated
    `csrfToken`. Return `401` if no valid session exists. This read-only
    request does not require an Origin header or the CSRF header.
  - `POST /api/auth/logout` — Requires an authenticated session, valid
    origin and `X-CSRF-Token` header. No request body is required. Return
    `204` after destroying the server-side session and clearing the cookie.
    Failures: `401` for no valid session, `403` for invalid origin or
    missing/invalid CSRF token, and a generic server error if the session
    cannot be destroyed.
  - The CSRF token is intentionally returned to the frontend after login
    and from `/api/auth/me` for the confirmed header flow; it is not a
    session ID or session secret. Error-body shape, origin allowlist details
    and any additional profile fields are implementation-level details to
    settle without changing the confirmed contract.
- **Password hashing:** Use the npm `argon2` package with Argon2id for
  password hashing. This confirmed choice is implemented with the Argon2id
  parameters recorded in [testing-evidence.md](./testing-evidence.md).
- **Testing approach:** The S01 integration and frontend evidence, including
  the HTTPS cookie scenario that remains Not Run, is recorded in
  [testing-evidence.md](./testing-evidence.md). Role-tampering and
  unauthorized-role tests remain later-slice proposals until a suitable
  role-protected operation exists.
- **HITL/AFK decision:** HITL.
- **Reason for HITL:** Authentication and session management are
  security-sensitive and require human inspection and approval.
- **Current status:** Complete. Implemented, verified (auth suite and browser
  checks) and on `main`. Password minimum and login throttling added in S08.
- **Major dependencies:** No earlier slice dependency. The approved
  `argon2` package, PostgreSQL-backed session storage and confirmed
  session-associated CSRF and origin-validation configuration are
  implemented.
- **Integration status:** On `main` (commits `9b82f50`, `32301fb`).

### S02 — Classroom Management

- **Objective:** Enable teacher-owned classroom creation and student joining
  using classroom codes.
- **Responsible member:** Cheema Murtaza (25i-3125), per the Git author of the
  S02 commits.
- **Acceptance criteria (refined from PRD FR-02 and FR-03):**
  1. Authenticated teachers can create multiple named classrooms with
     unique, securely generated joining codes.
  2. Teachers can list and manage only classrooms they own; students see
     only classrooms they have joined.
  3. Students can join with a valid code; invalid codes and duplicate
     memberships are rejected.
  4. A classroom owner can rename the classroom, regenerate its code and
     remove a student. Regeneration invalidates the old code while
     preserving current memberships.
  5. A student can leave a classroom. Removing or leaving deletes only
     the membership record, not academic records.
  6. The backend enforces roles, ownership and membership. Non-members
     cannot access classroom details, and students do not receive the
     owner-only code or roster.
  7. Authenticated state-changing requests require the configured trusted
     origin and session-associated CSRF token.
- **API contract:** `POST /api/classrooms` creates a classroom;
  `GET /api/classrooms` lists the authenticated user's classrooms;
  `GET /api/classrooms/:id` returns owner- or member-scoped details;
  `POST /api/classrooms/join` joins by code; `PATCH /api/classrooms/:id`
  renames an owned classroom; `POST /api/classrooms/:id/join-code`
  regenerates its code; `DELETE /api/classrooms/:id/members/:studentId`
  removes a student; and `DELETE /api/classrooms/:id/membership` lets a
  student leave. Mutations require the trusted Origin and
  `X-CSRF-Token`.
- **Testing approach:** Focused API tests cover teacher creation and
  validation, role and ownership enforcement, valid/invalid/duplicate
  joins, member-only visibility, code regeneration, member removal/leave,
  origin and CSRF checks. PostgreSQL migration and persistence tests remain
  required in a configured local database.
- **HITL/AFK decision:** HITL.
- **Reason for HITL:** Classroom codes and membership determine access to
  future academic records; a human must review backend authorization and
  the database migration.
- **Current status:** Complete and on `main`. The classroom suite passes with
  PostgreSQL in the full backend run (71 of 71).
- **Major dependencies:** S01.
- **Integration status:** On `main` (commits `8edd500`, `5933959`).

### S03 — Assignment and Rubric Management

- **Objective:** Let teachers manage classroom assignments and define
  rubric criteria.
- **Responsible member:** Ahmed Shahbaz.
- **Acceptance criteria (refined from PRD FR-04, FR-05 and FR-06):**
  1. Authenticated Teachers can create assignments only inside classrooms
     they own, with a title, optional description and deadline.
  2. A new assignment's deadline must be in the future; on edit, the
     deadline only needs to be a valid timestamp.
  3. A rubric has at least one criterion. Each criterion has a name, an
     optional description and a non-negative maximum mark; fractional marks
     are allowed. No maximum number of criteria is imposed.
  4. Total marks are calculated automatically from the criteria.
  5. The owning Teacher can edit the title, description and deadline.
  6. The rubric can be replaced only while unlocked; the assignment row is
     locked inside the transaction when replacing it. Once `rubric_locked_at`
     is set, rubric changes are rejected with `RUBRIC_LOCKED`.
  7. Classroom members can view assignments and their rubrics with no edit
     controls; non-members cannot access them.
  8. Writes require the trusted Origin and `X-CSRF-Token`; ownership and
     role are enforced in the service layer.
- **API contract:** `POST /api/classrooms/:classroomId/assignments`;
  `GET /api/classrooms/:classroomId/assignments`;
  `GET /api/classrooms/:classroomId/assignments/:assignmentId`;
  `PATCH /api/classrooms/:classroomId/assignments/:assignmentId`.
  See [architecture.md](./architecture.md) for the current API table.
- **Testing approach:** Unit and service tests, plus a PostgreSQL-backed API
  integration test; manual browser checks for Teacher and Student. Results
  are in [testing-evidence.md](./testing-evidence.md).
- **HITL/AFK decision:** HITL.
- **Reason for HITL:** Ownership, atomic rubric updates and lock behaviour
  are security-sensitive; human review required.
- **Current status:** Implementation complete; verified locally; merged to
  main.
- **Major dependencies:** S01, S02.
- **Integration status:** Branch
  `feature/slice-03-assignment-rubric-management`, commits `a68556c` and
  `0205a4e`; merged to main via PR #1 on 2026-11-21.
- **Scope note:** Slice 04 (student submission) is under group discussion.
  The rubric lock is implemented and tested at service level but can only be
  demonstrated end to end once submissions exist.

### S04 — Submission Management

- **Objective:** Allow students to submit and resubmit supported documents
  before the deadline; teachers view and download submissions.
- **Responsible member:** Muhammad Faiq Haider (25i-3073), per the Git author
  of the S04 commits.
- **Acceptance criteria:** Authorized students can submit an accepted PDF,
  DOC or DOCX file up to 10 MB before the deadline; unsupported, malformed or
  late submissions are rejected; every accepted version is retained and has a
  receipt; only the latest version is selected and downloadable; files remain
  private.
- **Testing approach:** Upload-validation unit tests and PostgreSQL-backed
  API tests; see [testing-evidence.md](./testing-evidence.md).
- **HITL/AFK decision:** HITL.
- **Current status:** Complete. Implemented, nine audit fixes applied, merged
  to `main`. Browser flow exercised in the S06 and S08 runs.
- **Major dependencies:** S01, S02, S03.
- **Integration status:** On `main` (commits `608a03c`, `54378a2`; merge
  `aed0104`).

### S05 — AI Evaluation Pipeline

- **Objective:** Extract document text locally and produce validated,
  rubric-based AI suggestions stored for teacher review.
- **Responsible member:** Cheema Murtaza (25i-3125), per the Git author of the
  S05 commits.
- **Acceptance criteria (refined from PRD FR-11–FR-14 and FR-12):**
  1. Accepting a valid S04 submission transactionally creates one durable
     pending evaluation job. A resubmission makes jobs for prior versions
     obsolete. Jobs cannot run before the assignment deadline.
  2. The in-process worker atomically claims due jobs with bounded
     concurrency and expiring leases. Expired claims are recoverable after
     restart without resetting live claims.
  3. Workers read only private stored files and locally extract supported
     PDF, DOC and DOCX text. OCR is not included; empty, malformed,
     unsupported or unreadable extracted content is visibly failed.
  4. The AI Adapter sends extracted text and the assignment's locked rubric
     to Gemini; original files and storage paths are never sent.
  5. AI output contains exactly one criterion result for every rubric
     criterion. Marks are finite, non-negative and no greater than the
     criterion maximum; explanations are present; the stored total is
     calculated from criterion marks.
  6. Valid suggestions and criterion-level explanations are persisted
     separately from final marks and become Ready for teacher review.
     S05 does not implement editing, final results or student-facing
     evaluation data.
  7. Permanent extraction/configuration/validation failures and exhausted
     transient failures become Error / Needs attention with safe,
     actionable error information and no saved marks.
  8. Before persistence, the repository verifies the worker lease, the
     assignment deadline, the accepted/latest submission version and the
     immutable rubric. A stale or superseded worker cannot save or replace
     the current evaluation.
  9. Teachers can inspect evaluation status without receiving AI marks
     through this status endpoint; Students cannot access it.
- **API contract:** S04 submission uploads remain unchanged. A new
  teacher-only `GET
  /api/classrooms/:classroomId/assignments/:assignmentId/evaluations`
  returns one row per enrolled student with `no_submission`, `queued`,
  `processing`, `ready_for_review` or `needs_attention` status and a
  sanitized error message where applicable. It never returns criterion
  marks or explanations. All persisted result detail remains for S06.
- **Testing approach:** Unit tests use generated synthetic PDF/DOCX
  documents and a mocked AI Adapter; PostgreSQL integration tests apply
  migrations 001–005. Cover PDF/DOCX extraction and DOC parser dispatch,
  empty/malformed content, strict criterion output validation and totals,
  transient/permanent provider failures, no marks on failure, expired-lease
  recovery, deadline gating, superseded versions, idempotency, and
  teacher-only status visibility. Gemini network calls are not part of
  routine automated tests.
- **AI workflow mode:** HITL.
- **Reason for HITL:** AI-generated marks and academic records need human
  review; worker concurrency, failure states, recovery and stale-result
  protection are consequential.
- **Current status:** Implemented on `s05-ai-evaluation`; 15 focused S05
  tests and 51 full backend tests pass. The requester reports an
  authenticated browser status request returned HTTP 200 with
  `ready_for_review` after changing the configured Gemini model. Human
  review and merge approval remain pending.
- **Major dependencies:** S03, S04.
- **Integration status:** On `main` (commits `227e7b9`, `aeb02a5`, `9d7c335`,
  `7e7f62b`).

### S06 — Teacher Review

- **Objective:** Enable teachers to inspect AI suggestions and explanations,
  edit final marks and mark each submission's review as complete.
- **Responsible member:** Ahmed Shahbaz (25i-2089), per the Git author of the
  S06 commits and the S06 test report.
- **Acceptance criteria (refined):**
  1. Only the teacher who owns the classroom can view the review roster, open
     a review, save final marks or mark a review as reviewed. A foreign
     teacher receives 404, a Student 403 and an unauthenticated request 401.
  2. Save and complete requests require the trusted Origin and a valid CSRF
     token.
  3. Final marks are stored in `final_results` (one row per submission,
     `reviewed` defaulting to FALSE) and `final_result_criteria`, separately
     from the S05 AI tables. Review never writes to the AI tables.
  4. Marks are exact decimal strings with at most two decimal places, between
     0 and each criterion's maximum. Floats, exponents, signs and spaces are
     rejected. The total returned is the database SUM, not a client or
     JavaScript value.
  5. Saving replaces the criterion marks and resets `reviewed` to FALSE.
     Completing requires saved marks for every rubric criterion.
  6. A review for a superseded (stale) submission is rejected with 409, and
     the check runs inside the transaction. A changed rubric returns
     409 `REVIEW_CRITERIA_CHANGED`.
  7. Teachers see AI suggestions and explanations read-only for
     `ready_for_review` submissions and can optionally copy them into the
     form fields (nothing is saved until they click Save). Submissions in
     `needs_attention` are graded manually with no AI fields.
  8. The roster response is extended additively with `reviewed` per row and
     `allSubmittedReviewed` (false when nothing is submitted; queued or
     processing work does not count as reviewed).
  9. Students never receive AI or final marks, review status or review
     controls. Release of results to students belongs to S07.
- **Out of scope:** Releasing results, student-visible marks or review status,
  and CSV export.
- **Testing approach:** PostgreSQL repository tests, API tests for
  permissions, Origin/CSRF and validation, real concurrency tests (two
  simultaneous saves; a save racing a resubmission), a frontend build check
  and a manual browser check. See [testing-evidence.md](./testing-evidence.md).
- **HITL/AFK decision:** HITL. Review marks are consequential academic
  records, and locking, stale-submission handling and access control need
  human review at each stage.
- **Current status:** Implemented and merged to `main` in three stages
  (A: migration, repository and service; B: routes, roster and API tests;
  C: teacher review UI). Full backend suite 60 passed, 0 failed, 0 skipped
  with migrations 001–006 applied; frontend build passes; local browser check
  performed for manual grading. Teammate review remains a shared project
  follow-up.
- **Major dependencies:** S03, S05.
- **Integration status:** Merged to `main` via PR #2.

### S07 — Final Results and Release

- **Objective:** Let teachers make one final assignment-level confirmation
  and let enrolled students view only their released final marks.
- **Responsible member:** Cheema Murtaza (25i-3125), per the Git author of
  commit `c71a298`.
- **Acceptance criteria (refined from PRD FR-10, FR-11 and FR-17–FR-19):**
  1. Only the owning Teacher can inspect release readiness or release an
     assignment's results. State-changing confirmation requires the trusted
     Origin and session-associated CSRF token.
  2. One durable release record is stored per assignment. The release
     transaction locks the assignment, rejects pre-deadline or unlocked
     rubrics, and rechecks every latest valid submission and its completed
     teacher review before committing.
  3. No-submission assignments are explicitly reported as `noSubmissions`;
     they do not require or permit a release confirmation. Students without
     submissions receive zero after an assignment's results are released.
  4. Confirmation is idempotent. Before release, any saved mark edit clears
     that submission's reviewed state in S06, so another final confirmation
     remains blocked until all submitted students are reviewed again.
  5. Students can retrieve only their own result while enrolled in the
     classroom and only after release. Before release the response contains
     no marks. After release it contains the final total and criterion marks,
     never AI suggestions, explanations or teacher review state.
  6. Post-release teacher mark edits replace the current final marks without
     grade history; subsequent student result reads show the changed marks
     and the assignment remains released.
  7. A student who submitted and then left/was removed remains in the
     teacher review roster, so that submission cannot silently block release.
- **API contract:** Teacher-only
  `GET /api/classrooms/:classroomId/assignments/:assignmentId/results`
  reports release state, no-submission state and review counts;
  teacher-only `POST .../results/release` performs final confirmation;
  Student-only `GET .../results/me` returns `{released:false}` before
  release, or the student's final-result DTO after release. Writes require
  trusted Origin and CSRF validation. Full response shapes are recorded in
  `architecture.md`.
- **Testing approach:** PostgreSQL-backed service/API tests for no
  submissions, deadline and reviewed-state gates, class/role access,
  Origin/CSRF, one-time concurrent release, no-submission zero, withheld
  pre-release marks, student DTO privacy, removed-member review visibility
  and post-release edits. Run full backend regression tests and frontend
  production build. A browser check and NFR-02 performance test remain
  separate follow-up evidence.
- **HITL/AFK decision:** HITL.
- **Reason for HITL:** Releasing academic results is consequential and
  intentionally requires a teacher's explicit final confirmation.
- **Current status:** Complete and on `main`. Migration 007 applied; release
  scenarios pass with PostgreSQL; CSV export was added later in S08.
- **Major dependencies:** S06.
- **Integration status:** Commit `c71a298` is on `main` and `origin/main`.

### S08 — Integration and Final Quality

- **Objective:** Resolve the findings of the S08 engineering audit, verify
  the integrated workflow and prepare the system for demonstration.
- **Responsible member:** Muhammad Faiq Haider (25i-3073), per the Git author
  of the S08 commits.
- **Scope decisions (project owner, 2026-11-23):**
  1. Deadline policy: free edits before the first submission; afterwards
     extension only while the deadline has not passed; frozen after release.
  2. When nobody submits, students see zero automatically after the deadline.
  3. Every submitted version keeps a receipt; file download stays latest-only.
  4. FR-20 rubric templates and FR-21 CSV export are in scope. The CSV uses
     the student's email address and account ID.
- **Acceptance criteria:** see the task checklist in
  [S08_ENGINEERING_AUDIT.md](./S08_ENGINEERING_AUDIT.md).
- **Testing approach:** Regression tests per fix and a cross-slice test that
  drives the real `app.js`; results in
  [testing-evidence.md](./testing-evidence.md).
- **HITL/AFK decision:** HITL.
- **Current status:** Complete. Committed and on `main`. 71 backend tests pass
  with PostgreSQL; frontend build passes; headless-browser smoke run passes.
- **Major dependencies:** S01–S07.
- **Integration status:** On `main` (commits `39979ff`, `062d80f`, `693a9fa`).
  Final test documents added in `f69b478`, `ad593b6`, `a93e5b9`, `2738742`.

## E. Current development position

- S01–S08 are on `main`; no work remains on side branches.
- Recorded review decisions: S03 Accept; S06 Revise then Accept per stage.
  The other slices were accepted by their slice lead at integration; a
  separate teammate sign-off is not recorded.
- Open before the demo: one live Gemini evaluation on the final build with a
  synthetic document; a human browser walkthrough of the complete flow.
- Not planned: NFR-02 against the real provider, HTTPS hosting, OCR,
  password reset (see README, Known limitations).
- The manual test packs in `docs/final-testing/` for S01, S02, S04, S05, S07
  and S08 are prepared plans; executed results are in `testing-evidence.md`.

- Classroom joining now accepts the equivalent local Vite origins
  `localhost:5173` and `127.0.0.1:5173`; the role and CSRF protections remain
  unchanged.
- S04 audit fixes have been implemented for public DTO exposure,
  deadline-aware eligibility, superseded downloads, safe streaming, receipt
  separation, authorization order and startup/transaction cleanup.
- No slice should be marked complete without implementation, verification
  and human review.
- Status changes must reflect actual progress; proposed tests are not test
  results.

## F. Risks and constraints

| Risk or constraint | Planning response |
|---|---|
| Limited development time | Keep slices small, prioritize the initial roadmap and avoid unapproved scope. |
| Free-tier AI API limitations | Treat provider capacity and availability as constraints; test with mocks where appropriate and record actual integration evidence. |
| File extraction failures | Include representative extraction failures in testing and make failures visible for teacher follow-up. |
| Session and authentication security | Verify session lifecycle, password hashing and protected access; do not treat frontend checks as security controls. |
| Integration conflicts | Integrate in small increments and verify interfaces across slice boundaries. |
| AI-generated incorrect marks | Treat suggestions as untrusted until reviewed; validate outputs and keep teacher review in the workflow. |
| Teacher approval before final release | Preserve teacher confirmation as a required gate before students receive final marks. |

## Plan history

The original initial snapshot remains
[plan-v01.md](./plan-history/plan-v01.md), the prior refinements remain
[plan-v02.md](./plan-history/plan-v02.md) and
[plan-v03.md](./plan-history/plan-v03.md), and the S01 planning baseline is
recorded in [plan-v04.md](./plan-history/plan-v04.md). This S02 status and
acceptance refinement is recorded in [plan-v05.md](./plan-history/plan-v05.md).
Keep all versioned snapshots as historical records; do not overwrite an
existing snapshot. For a meaningful future plan change, create a new
versioned snapshot and keep this file as the latest living plan.
The S03 merge status update is recorded in [plan-v07.md](./plan-history/plan-v07.md).
The S04 implementation baseline is recorded in
[plan-v08.md](./plan-history/plan-v08.md). The initial S05 scope and
implementation status is recorded in [plan-v09.md](./plan-history/plan-v09.md).
The completed S05 automated implementation baseline is recorded in
[plan-v10.md](./plan-history/plan-v10.md). The subsequent Gemini model
correction and local browser smoke-test status is recorded in
[plan-v11.md](./plan-history/plan-v11.md).
The S06 teacher review implementation status is recorded in
[plan-v12.md](./plan-history/plan-v12.md). The S07 release implementation
and verification status is recorded in
[plan-v13.md](./plan-history/plan-v13.md).
The S08 audit resolution, scope decisions and corrected slice statuses are
recorded in [plan-v14.md](./plan-history/plan-v14.md).
The final submission state (S08 committed and integrated, responsible members
filled in from Git history, open items) is recorded in
[plan-v15.md](./plan-history/plan-v15.md).
