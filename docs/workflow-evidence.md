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