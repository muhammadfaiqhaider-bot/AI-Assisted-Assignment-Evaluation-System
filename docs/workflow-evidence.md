# AI-Native Workflow Evidence

## Purpose

This record preserves the project context, AI-assisted work, human review,
testing and integration history for each development slice. It helps the
team distinguish proposed work from verified results and provides evidence
of decisions without inventing contributions, outcomes or approvals.

## Reusable slice evidence template

Copy this template for each slice. Record actual events and outcomes only;
use **TBD** until information is available.

### Slice [ID] — [Title]

- **Date:** TBD
- **Responsible group member:** TBD
- **Requirements and project context loaded:** TBD
- **Refined acceptance criteria:** TBD
- **AI workflow mode:** TBD — HITL or AFK
- **Reason for choosing the mode:** TBD
- **AI tool used:** TBD
- **AI task/prompt reference:** TBD
- **Important implementation iterations:** TBD
- **AI output accepted, revised or rejected:** TBD
- **Human reviewer's decision and reasoning:** TBD — Accept, Revise or Reject
- **Tests performed:** TBD
- **Major issues discovered:** TBD
- **How those issues were resolved:** TBD
- **Plan version used:** TBD
- **Integration and Git commit/PR reference:** TBD
- **Final slice status:** TBD

## S01 — Registration and Login

This record documents the S01 implementation. Human implementation review
is pending; the slice is not accepted or integrated.

- **Date:** 2026-11-20
- **Responsible group member / slice owner:** Muhammad Faiq Haider.
- **Requirements and project context reviewed:** [PRD.md](./PRD.md), [architecture.md](./architecture.md), [ADRs.md](./ADRs.md) (especially ADR-004), [AGENTS.md](./AGENTS.md), [plan.md](./plan.md), this workflow-evidence file, and [testing-evidence.md](./testing-evidence.md).
- **Refined acceptance criteria:** [plan.md, S01 acceptance criteria and confirmed API contract](./plan.md#s01--registration-and-login).
- **Confirmed S01 decisions:** Use `POST /api/auth/register`,
  `POST /api/auth/login`, `GET /api/auth/me` and `POST /api/auth/logout`.
  Registration accepts `email`, `password` and validated `Teacher` or
  `Student` role and does not log the user in. Use the npm `argon2` package
  with Argon2id. Successful login regenerates the session ID; sessions use
  PostgreSQL-backed storage. Cookies are HTTP-only, SameSite=Lax and Secure
  under HTTPS. Return a session-associated CSRF token after login and from
  `/api/auth/me`; send it in `X-CSRF-Token` for authenticated
  state-changing requests. Validate trusted origins on the state-changing
  `POST /api/auth/register`, `POST /api/auth/login` and
  `POST /api/auth/logout` endpoints; `GET /api/auth/me` does not require an
  Origin header.
  Backend authorization uses authenticated identity and the stored role,
  never client-supplied user IDs or role claims. API responses exclude
  passwords, password hashes, session IDs and session secrets. React
  restores auth state and presents role-appropriate pages; route guards are
  not security controls.
- **AI workflow mode:** HITL.
- **Reason for choosing the mode:** Authentication and session management
  are security-sensitive and require human inspection and approval.
- **Human review of previous documentation revision:** Revise. Requested
  corrections:
  1. Require trusted-origin validation only on state-changing authentication
     endpoints; do not require an Origin header for read-only
     `GET /api/auth/me`.
  2. Move role/user-ID tampering and unauthorized-role test proposals out of
     S01 until a suitable role-protected backend endpoint exists.
  3. Update the living plan to v04 and preserve it as a new snapshot without
     changing earlier plan snapshots.
- **AI tool used for implementation:** AI assistant using Copilot SDK in
  VS Code.
- **AI task/prompt reference:** Current S01 implementation request in this
  Copilot session; no external issue or pull request reference.
- **Important implementation iterations:** Added the S01 API, PostgreSQL
  schema/session storage, auth middleware and React flows. A browser check
  exposed a missing React JSX transform; added the official Vite React
  plugin and reran the browser checks. Dependency audit identified a
  React Router advisory; upgraded to the audited React Router 7 release.
- **AI output accepted, revised or rejected:** Revised during implementation
  to address the JSX runtime issue and dependency advisory. Human acceptance
  of the implementation is pending.
- **Human reviewer's implementation decision and reasoning:** Pending — no
  implementation review has occurred; awaiting the human review.
- **Tests performed:** `backend` `npm run migrate` completed;
  `backend` `npm test` passed 14 tests; `frontend` `npm run build`
  completed; `frontend` `npm audit` reported zero vulnerabilities.
  Browser checks covered Teacher and Student registration/login, role
  destinations, refresh restoration, frontend role guards and logout.
  HTTPS cookie behavior was not exercised; see
  [testing-evidence.md](./testing-evidence.md).
- **Major issues discovered:** The initial browser check found the frontend
  lacked a React JSX transform. Dependency audit also identified a
  React Router advisory.
- **How those issues were resolved:** Added `@vitejs/plugin-react`, reran
  the frontend build and browser flows, and upgraded React Router to
  version 7.18.6; a subsequent dependency audit reported zero
  vulnerabilities.
- **Plan version for S01:** v04 accepted planning baseline; its snapshot and
  earlier history were preserved.
- **Integration and Git commit/PR reference:** Not Started — no integration,
  commit or pull request has occurred.
- **Final slice status:** Implementation complete; human review pending.
  S01 is not accepted or integrated.

## S02 — Classroom Management

- **Date:** 2026-11-21
- **Responsible member:** Cheema Murtaza
- **Requirements and project context reviewed:** [PRD.md](./PRD.md)
  (FR-02, FR-03 and classroom business rules),
  [architecture.md](./architecture.md),
  [ADRs.md](./ADRs.md) (ADR-001, ADR-003, ADR-004 and ADR-005),
  [AGENTS.md](./AGENTS.md), [plan.md](./plan.md), and
  [testing-evidence.md](./testing-evidence.md).
- **Refined acceptance criteria:** Teacher-owned classroom creation and
  management; valid student joins; invalid/duplicate code rejection;
  ownership and member-only access; code regeneration without removing
  members; teacher removal and student leave without deleting academic
  records; trusted-origin and CSRF protection for mutations.
- **AI workflow mode:** HITL.
- **Reason for choosing the mode:** Classroom ownership and membership
  control access to later academic records and require human review of
  authorization behavior and database constraints.
- **AI tool used:** AI assistant using Copilot SDK in VS Code.
- **AI task/prompt reference:** User request in this session to implement
  Slice 02, set up the workspace, preserve the existing Slice 01 work and
  update documentation/evidence.
- **Important implementation iterations:** Added classroom persistence,
  service/controller/routes, session-backed role and ownership checks,
  React teacher/student classroom workflows, database migration, VS Code
  tasks, and focused HTTP-level tests using a test-only in-memory
  repository. Exposed exact test scope and database limitations in
  [testing-evidence.md](./testing-evidence.md).
- **AI output accepted, revised or rejected:** Revised during
  implementation based on route, access-control, workspace and evidence
  checks. Human acceptance remains pending.
- **Human reviewer's decision and reasoning:** Pending; no group member
  review or acceptance has occurred in this session.
- **Tests performed:** `node --test backend/test/classrooms.test.js` —
  8 passed; `npm run build:frontend` — passed; backend JavaScript
  `node --check` and `git diff --check` — passed. Both package installs
  completed with zero reported vulnerabilities. PostgreSQL migration,
  PostgreSQL persistence, full backend/S01 regression suite and browser
  testing were not run; see [testing-evidence.md](./testing-evidence.md).
- **Major issues discovered:** No PostgreSQL server was listening locally,
  `psql` was unavailable and `backend/.env` was absent. 
- **How those issues were resolved:** Added setup instructions and VS Code
  tasks without creating or committing a database password, session
  secret, or `.env` file. Database verification remains an explicit
  follow-up rather than a claimed pass.
- **Plan version used:** v05, preserving the prior v04 snapshot.
- **Integration and Git commit/PR reference:** Working locally on
  `feature/slice-02-classroom-management`, based on the existing Slice 01
  history. No commit, push or pull request was created.
- **Final slice status:** Implementation complete; focused tests and
  frontend build pass. PostgreSQL migration/integration and human review
  are pending. Slice 02 is not accepted or integrated.

## S03 — Assignment and Rubric Management

- **Date:** 2026-11-21
- **Responsible member:** Ahmed Shahbaz
- **Requirements and project context reviewed:** [PRD.md](./PRD.md)
  (FR-04, FR-05, FR-06), [architecture.md](./architecture.md) (section 7.3),
  [ADRs.md](./ADRs.md) (ADR-001, ADR-003, ADR-004, ADR-005),
  [AGENTS.md](./AGENTS.md), [plan.md](./plan.md), and the existing S02
  classroom code.
- **Refined acceptance criteria:** Teacher creates assignments (title,
  description, deadline) in an owned classroom; defines rubric criteria with
  names, descriptions and non-negative fractional maximum marks; total marks
  calculated automatically; assignment details editable; rubric replaceable
  only while unlocked; ownership and role enforced in the service layer;
  trusted-origin and CSRF protection on writes; classroom members can view.
- **AI workflow mode:** HITL.
- **Reason for choosing the mode:** Ownership, atomic rubric updates and
  lock behaviour are security-sensitive and need human review.
- **AI tool used:** GitHub Copilot (Copilot Fusion model) in VS Code.
- **AI task/prompt reference:** Copilot chat session "Slice 03: Assignment and
  rubric management", 2026-11-21.
- **Proposal review decision:** **Revise.** The agent's proposal was accepted
  with six changes: (1) lock the assignment row with `SELECT ... FOR UPDATE`
  when replacing a rubric; (2) add tests against the real PostgreSQL
  database; (3) require a future deadline on create only; (4) use
  `NUMERIC(8,2)` and return marks as numbers; (5) add no unapproved cap on
  the number of criteria; (6) update the architecture API table and leave
  plan and evidence files for the human.
- **Important implementation iterations:** The agent implemented migration
  003, repository, service, controller, routes, React pages, tests and the
  architecture API table. Its first test run hung because test cleanup
  callbacks did not resolve their server-close promises; the agent found and
  fixed this harness bug and reran the tests. Human testing then found: the
  UI lacked a way to add more than one criterion; a Student could join a
  classroom but not see its assignments; and the student view showed "No
  rubric criteria" despite a non-zero total and displayed the deadline in
  UTC instead of local time. The agent fixed each after being directed.
- **AI output accepted, revised or rejected:** Revised during implementation
  (above). Final implementation accepted after human checks.
- **Human reviewer's decision and reasoning:** **Accept.** The behaviour
  matched FR-04 to FR-06; manual browser checks passed for Teacher and
  Student; migration 003 applied to local PostgreSQL; the PostgreSQL-backed
  assignment test passed (4 passed, 0 skipped); the S02 regression tests
  passed (8 passed); the frontend build passed; no unrequested features were
  added.
- **Tests performed:** See [testing-evidence.md](./testing-evidence.md) (S03).
- **Major issues discovered:** Test-harness hang; missing multi-criterion UI;
  missing student assignments view; student view showing no rubric and a
  UTC deadline; the PostgreSQL integration test was skipped in the agent's
  own environment.
- **How those issues were resolved:** Cleanup bug fixed by the agent; UI
  controls and student view added by the agent; rubric and time-zone display
  fixed in commit `0205a4e`; the integration test was run by the human with
  the local `.env` loaded.
- **Known limitation:** The rubric lock after submissions begin cannot be
  demonstrated end to end until a submission slice exists.
- **Plan version used:** v06, preserving v05.
- **Integration and Git commit/PR reference:** Branch
  `feature/slice-03-assignment-rubric-management`; code commit `a68556c`
  ("S03: assignment and rubric management"); fix commit `0205a4e`
  ("S03: fix student rubric display and deadline time zone"); docs commit
  `beccd62`; pull request #1, merged into `main` on 2026-11-21.
- **Final slice status:** Implementation complete and verified locally;
  merged to `main` via PR #1 on 2026-11-21 after review by the slice owner
  (no separate teammate review recorded).

## S04 — Submission Management

- **Date:** 2026-11-22
- **Responsible member:** TBD — implementation work has not been assigned or
  independently reviewed.
- **Plan version:** v08.
- **Implementation state:** Implemented on
  `s04-submission-management`; human review pending.
- **Scope:** Student uploads/resubmissions, private storage, submission
  metadata, latest-submission selection, teacher rosters/downloads and
  existing rubric-lock integration.
- **AI workflow:** AI-assisted implementation using Copilot SDK in VS Code.
- **Human reviewer's decision:** Pending.
- **Tests performed:** Focused S04 unit tests; migration 004; S01/S02/S03/S04
  targeted suites; frontend production build. Exact results are recorded in
  `testing-evidence.md`.
- **Final slice status:** Implementation complete; browser/manual verification
  and human review pending.

### S04 audit fixes

- Public JSON DTO separation was implemented.
- Deadline-aware latest-submission, roster and download eligibility was
  implemented.
- Superseded submissions are blocked from direct file and receipt access.
- Safe asynchronous download statting and stream error handling were
  implemented.
- Receipt generation no longer requires the original file to exist.
- Membership/assignment authorization now precedes detailed upload validation.
- Transaction cleanup now retains files referenced by a committed row.
- DOCX central-directory and CRC validation were strengthened.
- Startup reconciliation now closes database resources and leaves a failed
  startup with a non-zero exit status.
- The real PostgreSQL HTTP workflow test passed.
- Human browser verification and human acceptance remain pending.

### Classroom joining bug fix

- **Date:** 2026-11-22.
- **Root cause:** The backend trusted-origin policy treated
  `localhost:5173` and `127.0.0.1:5173` as unrelated origins even though
  they are equivalent local Vite development origins.
- **Fix:** Added a narrowly scoped development-origin alias generation.
  Production/non-local origins remain exact-match only. Authentication,
  session role checks, CSRF validation and classroom membership checks remain
  unchanged.
- **Verification:** Classroom and authentication suites passed. A real HTTP
  temporary-account reproduction verified Student login, classroom creation,
  valid join with the `127.0.0.1:5173` origin and duplicate-join rejection.
- **Browser limitation:** The fix was not verified in an interactive Chrome
  browser session in this run.

## S05 — AI-Assisted Evaluation

- **Date:** 2026-11-22.
- **Responsible member:** i253125 (requester); roster name not independently
  confirmed.
- **Requirements and project context loaded:** [PRD.md](./PRD.md),
  [plan.md](./plan.md), [architecture.md](./architecture.md),
  [ADRs.md](./ADRs.md), [AGENTS.md](./AGENTS.md), S04 submission
  implementation and PostgreSQL tests, rubric persistence, current AI
  adapter placeholder and existing migration conventions.
- **Refined acceptance criteria:** Transactionally queue accepted S04
  submissions; defer processing until after deadline and rubric lock; locally
  extract supported file text; send text and rubric (never original bytes) to
  Gemini through the adapter; validate every criterion mark and calculate the
  total server-side; persist suggestions separately; mark failures for
  attention; recover expired jobs; reject stale/superseded completion; expose
  status only to the owning teacher without returning marks. S05 does not
  implement teacher editing or student result release.
- **AI workflow mode:** HITL.
- **Reason for choosing the mode:** AI marks are consequential academic
  suggestions; submission selection, rubric consistency, worker recovery and
  access control need human review.
- **AI tool used:** AI assistant using Copilot SDK in VS Code.
- **AI task/prompt reference:** S05 implementation request in this session;
  no external issue or pull request was referenced. Automated provider
  tests use mocked responses; a later user-operated local smoke request
  reached the configured provider.
- **Implementation plan before coding:** Preserve S01–S04; add the migration
  and durable job repository; enqueue in the existing S04 submission
  transaction; implement the in-process lease worker; extract documents
  locally; implement a Gemini adapter and strict validator; test with
  synthetic files/mocked provider; update architecture, plan history and
  evidence.
- **Important implementation iterations:**
  1. Connected evaluation-job enqueueing to the existing accepted-submission
     transaction and made resubmission supersede older jobs.
  2. Reviewed the first worker scaffold and removed duplicated claimed-job
     processing paths. Added shutdown waiting for a claim in progress and
     mapped missing/inaccessible stored files to a visible extraction error.
  3. The first PostgreSQL stale-job test attempt failed because its fixture
     moved the deadline backward before the already-submitted file, correctly
     making it ineligible. A short real-time deadline then proved flaky in
     the full suite. Replaced both with deterministic synthetic timestamps:
     an early claim is rejected while the deadline is future, and later
     timestamps keep each submission before its expired deadline. The final
     test verifies supersession, delayed stale completion and recovery of an
     expired latest-job lease without waiting on wall-clock timing.
  4. Kept Gemini calls mocked in automated tests. The user later reported
     that their local application reached Gemini but received HTTP 404.
  5. Checked the non-secret `GEMINI_MODEL` setting and current official
     Gemini model guidance. The configured `gemini-2.5-flash` is deprecated
     and API access is limited to existing users. Updated the default and
     local model setting to `gemini-3.5-flash-lite`, and added a safe,
     specific `AI_MODEL_NOT_FOUND` error for future 404 responses.
  6. The requester then supplied a local browser-console result after the
     configuration change: HTTP 200, `ready_for_review` and
     `errorCode: null`. The status response contains no marks. This
     user-provided observation supports a successful local end-to-end
     status check; the assistant did not independently repeat the live
     provider request.
- **AI output accepted, revised or rejected:** The S05 architecture and
  implementation approach were followed. The duplicated worker path and
  invalid test-time deadline manipulation were rejected and revised as
  described above. Mocked provider output is validated before persistence.
- **Human reviewer's implementation decision and reasoning:** Pending. No
  teammate review or acceptance has occurred; do not merge before review.
- **Tests performed:** See [testing-evidence.md](./testing-evidence.md),
  S05. Focused S05 (15 passed), S04 PostgreSQL regression (9 passed) and
  full backend (51 passed) runs are recorded there; migrations 001–005
  applied. Automated provider responses were mocked. Separately, the
  requester reported the successful local browser status request described
  above.
- **Known limitations:** No representative legacy binary DOC fixture was
  available; DOC parser dispatch used a stub, while PDF and DOCX parsing
  used generated documents. The local browser check exercised the
  status endpoint, not a teacher evaluation UI. No OCR, load/performance
  test or human review was performed.
- **Plan version used:** v11; prior snapshots remain unchanged.
- **Integration and Git commit/PR reference:** Branch
  `s05-ai-evaluation`, based on `origin/main` at `aed0104`, tracks
  `origin/s05-ai-evaluation`. The Gemini model correction is in commit
  `9d7c335`. These documentation updates are being prepared separately;
  no merge approval is recorded.
- **Final slice status:** Implementation, automated verification and the
  requester-reported local status smoke test are complete; teammate review
  and merge approval remain pending.

## S07 — Final Results and Release

- **Date:** 2026-11-23.
- **Requirements and project context loaded:** [PRD.md](./PRD.md) FR-10,
  FR-11 and FR-17–FR-19; [plan.md](./plan.md); [architecture.md](./architecture.md);
  [ADRs.md](./ADRs.md); [AGENTS.md](./AGENTS.md); merged S06 migration,
  review repository/service/routes and tests; teacher review UI; student
  assignment page; authentication, classroom-membership and CSRF patterns.
- **Initial verification before S07:** S06 review and API tests passed with
  PostgreSQL (9 passed, 0 failed, 0 skipped); migration 006 applied; S06
  frontend production build passed.
- **Implementation plan before coding:** Keep S06 final marks separate from
  S05 AI suggestions. Add one assignment-level durable release record and
  transactional release checks for deadline, rubric lock and every latest
  valid submission's completed review. Expose status/release to the owning
  teacher and final marks only to the enrolled student after release. Show
  the release control in the existing teacher review panel and student
  results on the assignment card. Verify with PostgreSQL-backed API tests,
  full backend regressions and a production frontend build.
- **AI workflow mode:** HITL.
- **Reason for choosing the mode:** Final publication of academic marks is
  consequential. The confirmation must be explicit, assignment-wide and
  protected by server-side ownership, review-completion and CSRF checks.
- **AI tool used:** AI assistant using Copilot SDK in VS Code; no Gemini or
  other external AI provider was used for S07.
- **Implementation iterations and decisions:**
  1. Added migration 007 for the single assignment-level release marker,
     isolated result repository/service/routes, teacher release controls
     and an enrolled-student-only result panel. Kept final-result rows and
     AI evaluation rows separate.
  2. First PostgreSQL API run exposed a stale `cm` alias after expanding the
     review roster to include submitted students who had left the classroom.
     Corrected the lateral query to use the roster CTE alias.
  3. The same run showed the no-submission state was being checked after the
     deadline gate. Reordered checks so an empty assignment remains the
     distinct no-confirmation state required by FR-11.
  4. Added database-backed deadline/rubric-lock checks, and concurrency
     verification that simultaneous confirmation requests persist only one
     release record. Student result tests confirm pre-release withholding,
     no AI metadata, zero for missing work and visibility of post-release edits
     on subsequent result reads.
- **AI output accepted, revised or rejected:** No generated grading output
  was used in S07. The two initial SQL/test issues above were corrected
  before accepting the final PostgreSQL run. No S06 final mark values were
  altered except synthetic fixtures created and cleaned by the tests.
- **Human review decision:** Pending; no teammate acceptance or merge
  approval has occurred.
- **Tests performed:** See [testing-evidence.md](./testing-evidence.md),
  S07. Migrations 001–007 applied; focused S06/S07 suite passed (10 tests),
  full backend suite passed (61 tests, 0 skipped), and frontend production
  build passed.
- **Known limitations:** Interactive browser testing of S07 UI and NFR-02
  performance testing were not run. CSV export (PRD FR-21) is outside the
  current S07 plan scope and remains to be scoped. Post-release edits update
  the current result for subsequent student reads; grade history is not
  retained, as required.
- **Plan version used:** v13; prior snapshots, including v12, remain
  unchanged.
- **Integration and Git reference:** Branch
  `s07-Final-Results-and-Release`, based on merged S06 commit `150109b`.
  No S07 commit, push, pull request or merge was made during this task.
- **Final slice status:** Implementation and automated verification are
  complete on the separate branch; human review and merge approval remain
  pending.
## S06 — Teacher Review

- **Date:** 2026-11-22.
- **Responsible member:** i253125 (requester); roster name to be confirmed
  by the group.
- **Requirements and project context loaded:** [PRD.md](./PRD.md),
  [plan.md](./plan.md), [architecture.md](./architecture.md),
  [ADRs.md](./ADRs.md), [AGENTS.md](./AGENTS.md), S03 assignment and rubric
  code, S05 evaluation tables, repository, status endpoint and PostgreSQL
  fixtures, and the existing teacher assignment page and `api.js` helpers.
- **Refined acceptance criteria:** See plan.md, S06. Teacher-only review with
  exact decimal marks, a database-calculated total, stale-submission
  protection, manual grading for `needs_attention`, an additive roster
  extension and no student visibility.
- **AI workflow mode:** HITL, with a human review gate after each of three
  stages.
- **Reason for choosing the mode:** Final marks are academic records.
  Locking, stale-submission handling, concurrency and access control are
  consequential and needed human review before each next stage began.
- **AI tool used:** Copilot agent in VS Code for implementation. Claude
  (Anthropic, via claude.ai) was used as a separate assistant to review diffs,
  interpret test output and write the stage prompts.
- **AI task/prompt reference:** Stage A, B and C prompts and the validation
  fix prompt in the requester's Copilot chat; no external issue or pull
  request was referenced.
- **Implementation plan before coding:** Approved SQL for migration 006 keyed
  by `submission_id`; lock order assignment, submission, job, evaluation,
  rubric, final result; final marks kept in separate tables from the AI data;
  three stages with a review between them.
- **Important implementation iterations:**
  1. **Stage A (migration, repository, service).** Reviewed the full diff. All
     20 tests passed, but every test mocked the database, so the new SQL had
     never run. Decision: **Revise**. Six fixes were requested: a PostgreSQL
     locking error in `completeReview` (`FOR UPDATE` on the nullable side of a
     LEFT JOIN), the wrong error code for a non-reviewable status, a plain
     `Error` for a rubric mismatch instead of 409
     `REVIEW_CRITERIA_CHANGED`, the total taken from JavaScript instead of the
     database SUM, verification of the S05 status values, and PostgreSQL-backed
     repository tests. After the revision the full suite showed 57 passed. The
     real-database test then exposed a timestamp-precision bug: PostgreSQL
     timestamps carry microseconds but node-postgres rounds them to
     milliseconds, so a submission could look newer than itself and be
     rejected as stale. The comparison was moved into SQL. Decision:
     **Accept**. Committed as `86736c8`.
  2. **Stage B (routes, roster, API tests).** The agent's first run skipped
     the PostgreSQL tests because `DATABASE_URL` was not set, so its pass
     count proved nothing about them. The requester ran the full suite with
     `--env-file=.env`: 60 passed, 0 failed, 0 skipped. Review of the diff
     found `router.use(requireAuthentication)` too broad for a router mounted
     at `/api/classrooms`, because unknown URLs would return 401 instead of
     404. It also found missing write-access tests and a weak save-versus-
     resubmission assertion. Decision: **Revise**. The agent put authentication
     on each route, added Student, foreign-teacher and unauthenticated
     PATCH/POST tests (with a check that no `final_results` row was created),
     and added a deterministic resubmit-then-complete case returning 409
     `SUBMISSION_SUPERSEDED`. Committed as `83f3637`.
  3. **Stage C (teacher review UI).** The agent presented a plan before
     editing any file. Decision: **Approve with changes**: the review UI goes
     in a new `TeacherReview.jsx` with only a minimal change to
     `ClassroomsPage.jsx`; new CSS uses a `.review-` prefix and existing rules
     are untouched; optional "Use AI suggestion" buttons only fill the form
     and save nothing; `needs_attention` is labeled "Error / Needs
     attention". The frontend build passed. Committed as `67c78bc`.
  4. **Local browser check and validation fix.** The first browser run showed
     that invalid marks (`abc`, `4.555`) disabled the Save button but gave no
     explanation. A follow-up prompt asked the agent to render the validation
     messages under the affected inputs without touching the backend. After
     the fix, `abc`, `-0`, `9.999` and `12` each showed a message with a red
     input border, Save stayed disabled, the typed values were kept and the
     saved total did not change. Committed as `df765f3`.
  5. **Scope decision.** The requester asked whether students should see their
     review status. The plan assigns student-visible results to S07, and
     showing review status or marks before release would conflict with the
     release gate, so S06 deliberately shows students nothing. The browser
     check confirmed the student view contains no marks, review status or
     review controls.
- **AI output accepted, revised or rejected:** Accepted after revision at each
  stage. Rejected or revised: tests that mocked the database as evidence for
  new SQL, the locking query that PostgreSQL rejects, the plain-`Error`
  rubric mismatch path, the JavaScript-calculated total, router-wide
  authentication, and the first UI version that blocked invalid marks without
  explaining why.
- **Human reviewer's implementation decision and reasoning:** Each stage was
  reviewed by the requester, assisted by diff review in the separate assistant
  described above, with an Accept or Revise decision and the reasons given
  above. Teammate review and merge approval: Pending.
- **Tests performed:** See [testing-evidence.md](./testing-evidence.md), S06.
  The full backend suite passed against PostgreSQL (57 after Stage A, 60 after
  Stage B, 0 skipped), the frontend build passed, and the local browser check
  covered manual grading, validation messages, saving, marking as reviewed,
  the notice shown when a Reviewed review is edited, and the student view.
- **Known limitations:** The "Use AI suggestion" buttons were not tested in the
  browser, because no completed AI evaluation was available locally (they are
  covered only by repository tests that read suggestions). Resubmission while a
  review is open and a second teacher account were checked by automated tests
  only. For the manual-grading check, the evaluation job was set to
  `needs_attention` with a direct local database update. There are no
  frontend component tests and no load tests. Releasing marks to students is
  S07.
- **Plan version used:** v12; prior snapshots remain unchanged.
- **Integration and Git commit/PR reference:** Branch `s06-teacher-review`.
  Commits: `86736c8` (Stage A), `83f3637` (Stage B), `67c78bc` (Stage C UI),
  `df765f3` (validation messages), `3f0fce0` (initial documentation). PR:
  [  [PR #2](https://github.com/muhammadfaiqhaider-bot/AI-Assisted-Assignment-Evaluation-System/pull/2).].
- **Final slice status:** Implementation, automated verification and a local
  browser check are complete; teammate review and merge approval remain
  pending.

## S08 — Integration and Final Quality

- **Date:** 2026-11-23
- **Responsible group member:** TBD — group confirmation needed.
- **Requirements and project context loaded:** PRD, architecture, ADRs,
  plan v13, all source, migrations and tests; the S08 engineering audit.
- **AI workflow mode:** HITL.
- **Reason for choosing the mode:** Changes touch marks, deadlines,
  authentication and release; the project owner made four scope decisions
  before implementation (recorded in `S08_ENGINEERING_AUDIT.md`).
- **AI tool used:** Claude (Anthropic).
- **Important implementation iterations:** inspection-only audit; owner
  decisions on deadline policy, no-submission zero, receipts and FR-20/FR-21
  scope; implementation in batches (correctness, reliability, security and
  submissions, templates and CSV, frontend, deployment and docs), with the
  full backend suite run after each backend batch.
- **AI output accepted, revised or rejected:** Pending human review. Nothing
  was committed or pushed.
- **Human reviewer's decision and reasoning:** Pending.
- **Tests performed:** see `testing-evidence.md`, section S08.
- **Major issues discovered:** see `S08_ENGINEERING_AUDIT.md`.
- **Plan version used:** v14.
- **Integration and Git commit/PR reference:** none; uncommitted working
  tree on `s08-final-slice`.
- **Final slice status:** Implementation and automated verification
  complete; live Gemini verification and human review pending.

