# Engineering Audit: AI-Assisted Rubric-Based Assignment Evaluation System

**Audit date:** 23 November 2026\
**Prepared from:** Claude Max engineering audit PDF\
**Audit mode:** Inspection-only\
**Project branch reported by the audit:** `s08-final-slice`\
**Reported HEAD:** `c71a298` --- "S07 test passed human running needed"

> This document summarizes the external engineering audit for project
> tracking. Findings are audit observations, not automatic approval to
> implement every recommendation. Confirm high-impact findings against
> the current working tree before changing code.

------------------------------------------------------------------------

## 1. Executive summary

The audit describes the application as a functioning prototype whose
**manual-grading workflow works end to end**, but which is **not yet
ready for a trustworthy final demonstration or public deployment**.

The most important findings are:

1.  **P0 --- ASG-01:** Editing an assignment deadline after submissions
    or release can change which submission is considered eligible. The
    auditor reproduced released marks changing to zero and student
    result requests returning HTTP 500.
2.  **P1 --- ENV-01:** The delivered backend dependency installation is
    missing document-extraction packages that are present in the
    lockfile. In the audit environment, document extraction failed and
    two tests failed as a consequence.
3.  **P1 --- AI-01:** Failed evaluations in `needs_attention` cannot be
    retried, so a temporary configuration or provider failure can
    permanently force manual grading.
4.  **P1 --- DEP-01:** In production behind an HTTPS-terminating proxy,
    Express does not trust the proxy. Login returned 200 but did not
    issue a session cookie.
5.  **High --- SEC-01:** The application accepts one-character passwords
    and has no login throttling.
6.  **P2 --- PRD-01 / PRD-02:** Rubric templates (FR-20) and CSV export
    (FR-21) are absent. FR-21 also depends on student name/ID fields
    that are not in the current schema.

The audit found several sound foundations: Argon2id password hashing,
session regeneration/destruction, CSRF and origin checks, route-level
ownership and membership checks, parameterized SQL, private UUID-based
file storage, atomic evaluation-job claiming, stale-submission
protection, and idempotent result release.

**Overall assessment:** keep the approved layered-monolith architecture.
Prioritize data integrity, dependency installation, AI recovery,
production session behavior, and real end-to-end verification. Do not
begin a broad rewrite or unrelated refactoring.

------------------------------------------------------------------------

## 2. Audit scope and limitations

Claude reports that this was an inspection-only audit and that no
project files, migrations, dependencies, branches, or project databases
were changed. Runtime checks were performed using a scratch copy and a
throwaway PostgreSQL 16 instance.

The audit reports the following checks:

  ----------------------------------------------------------------------------------------
  Check                                                Reported result
  ---------------------------------------------------- -----------------------------------
  Migrations 001--007 on a clean database, including a Passed twice
  second run                                           

  Full backend suite using                             59 passed, 2 failed, 0 skipped (61
  `node --env-file=.env --test --test-concurrency=1`   total)

  Default `npm test`                                   52 passed, 1 failed, 8 skipped

  Scripted 20-step HTTP workflow                       Manual-grading steps passed; AI
                                                       steps 13--15 blocked

  Backend startup                                      Passed in scratch copy

  Frontend production build                            Blocked by platform-specific
                                                       installed binaries; not verified

  Frontend automated tests                             None found

  Live Gemini evaluation                               Not run

  30-submission performance test                       Not run

  HTTPS production-cookie test                         Not run as a full human/browser
                                                       verification
  ----------------------------------------------------------------------------------------

The auditor used Linux, Node 22.23.5 and PostgreSQL 16.15. The team's
environment may differ. One PDF extraction caveat is recorded: the
auditor's environment resolved a globally installed `pdfjs-dist`, so the
PDF extraction result does not verify the project's pinned installation.

------------------------------------------------------------------------

## 3. Architecture and repository assessment

### Approved architecture

The project follows the approved **Layered Monolith** design:

-   Routes → controllers → services → repositories → PostgreSQL.
-   Authentication, role, origin, CSRF, upload-validation and
    error-handling middleware.
-   An in-process evaluation worker polling database-backed jobs.
-   A provider-neutral AI Adapter with Gemini as the provider
    implementation.
-   Private local file storage using server-generated UUID names.
-   React frontend using relative `/api` requests and the Vite
    development proxy.

The auditor found no reason to replace this architecture.

### Noted implementation/documentation differences

-   The frontend is primarily a shared `ClassroomsPage.jsx` plus
    `TeacherReview.jsx`, rather than separate teacher/student page
    trees.
-   `frontend/src/pages/teacher` and `frontend/src/pages/student` are
    empty placeholders.
-   The architecture document lists routes that are not implemented and
    describes frontend page folders that are empty.
-   Express does not currently serve the built frontend, although the
    architecture documentation assumes it can.
-   The audit reports `ClassroomsPage.jsx` at about 942 lines and
    `TeacherReview.jsx` at about 589 lines. The auditor recommends not
    splitting these solely for cleanup during S08.

### Reported Git state

-   Branch: `s08-final-slice`
-   Working tree: clean
-   HEAD: `c71a298`
-   `main` and `origin/main` reportedly point to the same commit.
-   The audit says S05 and S07 commits are already on
    `main`/`origin/main`, despite stale documentation saying they remain
    unmerged.

**Action:** verify this Git state locally before relying on it; a ZIP's
Git metadata can become stale after later commits.

------------------------------------------------------------------------

## 4. Slice-by-slice audit summary

### S01 --- Authentication and authorization

**Implemented:** teacher/student registration, login/logout, Argon2id
hashing, session regeneration on login, session destruction on logout,
PostgreSQL session store, CSRF token checks, origin allow-list, role
middleware, protected routes, and session restoration through
`/api/auth/me`.

**Gaps and risks:** - Any non-empty password is accepted. - Login has no
throttling. - Session lifetime has no explicit `maxAge`. - A 401 during
an expired session is shown inline rather than reliably returning the
user to login. - Production login behind an HTTPS proxy fails to issue a
cookie because proxy trust is not configured.

**Tests:** 15 authentication tests reportedly passed. This was the only
test file loading the real `app.js`.

**Human verification:** production HTTPS cookie behavior and formal
slice acceptance remain pending.

### S02 --- Classroom management

**Implemented:** classroom creation/listing/renaming, join-code
generation and regeneration, student joining/leaving, member removal,
owner-only roster and join-code access, and authorization checks.

**Gaps and risks:** - Most classroom tests use an in-memory fake
repository; the SQL in `classroomRepository.js` has no direct test. -
Join attempts are not rate-limited (auditor classifies this as low
risk). - Human review remains pending.

### S03 --- Assignment and rubric management

**Implemented:** assignment creation and editing, rubric
creation/replacement, transactional creation, rubric locking on first
submission, decimal maximum marks, and read-only rubric visibility for
students.

**Important gaps:** - **ASG-01:** deadline edits are unrestricted and
can corrupt submission eligibility and released results. - **BE-03:**
totals calculated using JavaScript floating-point addition can display
`0.30000000000000004` instead of `0.30`. - **BE-01:** the 16 KB JSON
body limit can reject a rubric whose individual fields are within their
stated limits. - Rubric templates (FR-20) are absent. - The PRD does not
specify a draft/publish state; immediate assignment visibility is
therefore recorded as a scope note, not a confirmed defect.

### S04 --- Submission management

**Implemented:** PDF/DOC/DOCX support, extension/MIME/signature checks,
10 MB limit, authorization before reading upload bodies, UUID storage
names, SHA-256, accepted-submission uniqueness, transactional
resubmission/superseding, deadline re-check under a row lock, receipts,
authorized downloads, missing-file 410 behavior, and startup orphan
cleanup.

**Gaps and risks:** - **SUB-01:** non-ASCII filenames may be corrupted
during upload/download. - **SUB-02:** receipts and downloads for
superseded versions return 404, while FR-09 refers to every accepted
submission. - **SUB-03:** roster consistency needs checking after
membership changes. - Human browser verification remains pending.

### S05 --- AI-assisted evaluation

**Implemented in code:** database-backed jobs, atomic job claiming,
leases, retry limits, document extraction adapters, Gemini adapter,
output validation, rubric suggestions, and visible failure states.

**Important gaps:** - **ENV-01:** required extraction packages were
absent from the delivered `node_modules`. - **AI-01:** a
`needs_attention` job cannot be re-queued. - **AI-02:** rate-limit
retries are too fast for free-tier rate limits and do not use
`Retry-After`. - **AI-03:** parser errors are hidden as
`DOCUMENT_UNREADABLE` and not logged, masking configuration failures. -
**AI-04:** the prompt does not state the two-decimal marks rule, so a
third decimal can cause permanent validation failure. - **AI-05:** the
actual Gemini model/key combination was not verified in the audit. - A
successful live AI evaluation was not observed by the auditor.

**Status:** implementation exists, but real-provider execution remains
unverified.

### S06 --- Teacher review

**Implemented:** teacher review, AI suggestions and explanations,
editable criterion marks, decimal validation, manual grading, saving
review changes, reviewed status, and protection against stale
submissions.

**Gaps and risks:** - The AI suggestion controls ("Use AI suggestion" /
"Use all AI suggestions") were not exercised in the recorded browser
evidence. - The audit reports manual grading works, but AI-assisted
review remains unverified. - Teammate review is pending.

### S07 --- Final results and release

**Implemented:** readiness checks, final result records, release
records, teacher-controlled release, idempotency/concurrency
protections, student result access, and post-release updates.

**Important gaps and risks:** - **ASG-01** can corrupt the relationship
between the current deadline, accepted submission, and already released
marks. - **RES-01:** when an assignment has no submissions, release is
refused and students never see a zero, despite the missing-submission
requirement needing clarification. - CSV export (FR-21) is absent. -
Browser walkthrough and formal human acceptance remain pending.

### S08 --- Integration and quality assurance

The audit agrees that S08 has substantial work even if FR-20 and FR-21
are deferred. Main categories:

-   Fix data-integrity and cross-slice issues.
-   Reinstall and verify dependencies.
-   Prove the real AI path using synthetic documents.
-   Add AI retry/recovery and rate-limit-aware handling.
-   Add a real-app cross-slice integration test.
-   Make test commands report skipped tests honestly.
-   Complete security and deployment hardening.
-   Reconcile documentation and record human reviews.
-   Run browser acceptance and performance checks.

------------------------------------------------------------------------

## 5. Database and data-integrity findings

### Strengths reported

-   Migrations 001--007 passed twice on a clean PostgreSQL database.
-   Resubmission superseding and job insertion occur transactionally.
-   A unique constraint on `evaluation_jobs.submission_id` prevents
    duplicate jobs.
-   Job claiming is row-locked/atomic.
-   Stale workers do not save stale evaluations.
-   Teacher review replacement is transactional and resets reviewed
    status.
-   Concurrent review saves and double release have test coverage.

### Database concerns

  ---------------------------------------------------------------------------------
  ID                      Finding                           Impact / note
  ----------------------- --------------------------------- -----------------------
  DB-01                   No migration ledger/version       Acceptable for the
                          tracking; migration files are     current small project
                          rerun and rely heavily on         only if understood;
                          idempotent DDL                    existing-database
                                                            upgrade was not
                                                            verified

  DB-02                   `evaluation_jobs.attempt_count`   Raising retry attempts
                          has a database CHECK constraint   in code alone would
                          fixed at 0--3                     cause database
                                                            failures; migration may
                                                            be required

  DB-03                   `users` stores email and role but FR-21 CSV requirement
                          no student name or student ID     cannot be met as
                                                            written without a
                                                            scope/schema decision

  DB-04                   Submission eligibility is         Core cause of ASG-01;
                          recalculated from the live        historical eligibility
                          assignment deadline               is not preserved

  DB-05                   Release records cascade on        No current delete
                          assignment deletion, unlike other route, but note the
                          academic tables                   inconsistency

  DB-06                   Missing-submission zero marks are Needs policy
                          derived at request time, not      clarification and
                          persisted                         consistent result
                                                            behavior

  DB-07                   Upgrade against the team's        Mark as not verified
                          existing database was not tested  
  ---------------------------------------------------------------------------------

------------------------------------------------------------------------

## 6. Security audit

The auditor found no critical vulnerability, but the application is not
yet hardened for public internet deployment.

  ---------------------------------------------------------------------------
  ID                Severity          Finding            Recommended
                                                         direction
  ----------------- ----------------- ------------------ --------------------
  SEC-01            High              One-character      Enforce a
                                      passwords          server/client
                                      accepted; no login minimum and add a
                                      throttling         modest in-memory
                                                         per-email/per-IP
                                                         limiter

  SEC-02            Medium            The supplied       Rotate the session
                                      archive reportedly secret and database
                                      included           password if the
                                      `backend/.env`     archive was shared;
                                      with a real local  exclude `.env` from
                                      database password  future archives
                                      and session secret 

  SEC-03            Medium            No security        Disable
                                      headers; Express   `x-powered-by`; add
                                      `X-Powered-By`     appropriate headers
                                      remains enabled    after approval

  SEC-04            Medium            Extracted student  Keep synthetic-data
                                      text is sent to a  testing; record
                                      free-tier AI       privacy approval
                                      provider           before using real
                                                         student work

  SEC-05            Low               Anyone can         Confirm this is
                                      self-register as a acceptable for the
                                      teacher            intended course/demo
                                                         context

  SEC-06            Low               No explicit        Set a deliberate
                                      session cookie     session expiry
                                      `maxAge`           

  SEC-07            Low               Unknown emails     Consider consistent
                                      skip password      timing and response
                                      hashing, and       behavior
                                      duplicate          
                                      registration       
                                      reveals existing   
                                      email              

  SEC-08            Low               Legacy DOC and     Document/mitigate
                                      DOCX decompression decompression-bomb
                                      validation has     risk
                                      limits             

  SEC-09            Low               Submission text    Keep teacher review
                                      may contain        mandatory and make
                                      prompt-injection   the risk clear in
                                      instructions       teacher-facing
                                                         guidance
  ---------------------------------------------------------------------------

**Controls the auditor reports as working:** Argon2id, session
regeneration/destruction, HTTP-only/SameSite cookie configuration, CSRF
and origin checks, ownership/membership enforcement, parameterized SQL,
UUID storage keys, path traversal guards, private file downloads,
generic 5xx responses, and API keys not being returned to clients.

------------------------------------------------------------------------

## 7. Backend, frontend and AI operational findings

### Backend

-   Overall structure is described as consistent and readable.
-   Express 5 async error propagation and graceful shutdown are used.
-   Error responses follow a common shape.
-   Transaction boundaries are kept in repositories.

Other low-priority observations include duplicated validation/ownership
helpers, redundant authentication lookups due to router mounting, sparse
server-side error logging, and a clock-source mismatch between deadline
comparison and stored submission timestamps. Avoid broad refactoring
unless a specific fix touches these areas.

### Frontend

The audit records these issues:

-   **FE-01:** some status labels are incorrect (including "Not started"
    where the status should communicate a missing submission).
-   **FE-02:** status/roster views do not refresh automatically.
-   **FE-03:** request fan-out may threaten the under-five-second
    page-action target.
-   **FE-04:** a 401 after session expiry leaves the user on a logged-in
    screen with an inline error.
-   **FE-05:** upload response parsing assumes JSON and can expose a raw
    parse error if a proxy returns HTML.
-   **FE-06:** students can download a receipt but not their own
    submitted file, although the API supports authorized download.
-   **FE-07:** registration UI has no minimum password length.
-   **FE-08:** students may see "Final results have not been released"
    permanently for assignments with no submissions.

Do not split large components merely for style during S08.

### AI pipeline

The job infrastructure is considered a strong part of the
implementation, but real AI execution was not proven. Priorities are
dependency installation, a working retry path, useful extraction
diagnostics, correct rate-limit backoff, and a verified model/key
configuration.

------------------------------------------------------------------------

## 8. PRD compliance and scope decisions

The audit classifies the 21 functional requirements as: 14 implemented,
4 partial, 1 coded but unproven/unclear (AI evaluation), and 2 missing.
Measurable non-functional targets have not been verified.

### Missing requirements

-   **FR-20 --- Rubric templates:** no table, service, route, or UI.
-   **FR-21 --- CSV export:** no route or UI; student names and IDs are
    also absent from the schema.

The audit notes that FR-20 and FR-21 appear as TA-feedback additions
rather than part of the client-validated baseline, and the current S08
plan defines integration/QA rather than new features. They should **not
be silently added to S08**.

### Decisions required before related implementation

1.  Confirm whether FR-20 and FR-21 are required by the TA. Either
    schedule them as a separate slice or formally defer/update the PRD.
2.  If CSV is required, decide what student identity fields mean: add
    student name and roll number, or confirm whether email/internal ID
    is acceptable.
3.  Decide whether students should see zero after the deadline when an
    assignment has no submissions, even though the assignment skips
    teacher confirmation.
4.  Define the deadline-edit policy after submissions begin and after
    results are released.
5.  Decide whether superseded accepted submissions retain retrievable
    receipts.
6.  Confirm whether assignment visibility immediately after creation is
    intended; the PRD does not currently require a separate publish
    state.

------------------------------------------------------------------------

## 9. Deployment readiness

**Local development:** described as good once dependencies are
reinstalled.

**Public deployment:** not ready.

  --------------------------------------------------------------------------------------------
  ID                      Priority                Finding
  ----------------------- ----------------------- --------------------------------------------
  DEP-01                  P1                      Secure session cookie is withheld behind
                                                  HTTPS proxy because Express trust proxy is
                                                  unset

  DEP-02                  P2                      Express does not serve `frontend/dist`;
                                                  frontend relative API paths are not wired
                                                  for a same-origin production build

  DEP-03                  P2                      Local submission storage can be lost on
                                                  hosts with ephemeral disks

  DEP-04                  P3                      In-process worker may pause when the hosting
                                                  service sleeps

  DEP-05                  P3                      Hosted database TLS/pool configuration needs
                                                  review

  DEP-06                  P3                      README lacks a complete production
                                                  configuration/start/migration/health-check
                                                  guide; no health endpoint

  DEP-07                  P3                      Logging is minimal; unhandled rejection
                                                  behavior needs review
  --------------------------------------------------------------------------------------------

The auditor's low-budget direction is to retain one Node process serving
both API and built frontend from one origin, plus PostgreSQL and
persistent file storage. Avoid selecting a provider until its current
cost, disk persistence, sleep behavior, and terms are checked. Local
demonstration remains the lowest-risk immediate route.

------------------------------------------------------------------------

## 10. Prioritized S08 implementation roadmap

The following tasks are transcribed and organized from the audit
roadmap. They are recommendations, not authorization to implement all
tasks automatically.

  -----------------------------------------------------------------------------
  Task              Priority          Work                 Main dependency /
                                                           acceptance
  ----------------- ----------------- -------------------- --------------------
  S08-T01           P1                Reinstall            Full backend suite
                                      backend/frontend     passes; missing
                                      dependencies from    modules fail startup
                                      lockfiles; add clear clearly
                                      startup checks for   
                                      extraction modules   

  S08-T02           P0                Guard deadline edits Requires deadline
                                      and handle           policy decision;
                                      missing-result case  PostgreSQL
                                      (ASG-01)             regression tests
                                                           prove released marks
                                                           cannot change

  S08-T03           P1                Configure Express    Secure cookie issued
                                      trust proxy in       behind trusted HTTPS
                                      production           proxy

  S08-T04           P1                Add                  Refuse retry for
                                      teacher-authorized   superseded,
                                      retry endpoint and   reviewed, released,
                                      UI for failed AI     or foreign work
                                      evaluations          

  S08-T05           P1                Verify real Gemini   At least one real
                                      path with valid      evaluation reaches
                                      key/model and        `ready_for_review`
                                      synthetic PDF/DOCX;  
                                      record evidence      

  S08-T06           P2                Log extraction       Logs expose cause
                                      causes and           without logging
                                      distinguish          document contents
                                      configuration errors 
                                      from unreadable      
                                      documents            

  S08-T07           P2                Add rate-limit-aware Mocked 429 and
                                      backoff and tell AI  decimal validation
                                      the two-decimal      tests; consider DB
                                      marks rule           constraint if
                                                           attempts change

  S08-T08           P2                Add cross-slice      Upload → worker →
                                      end-to-end test      review → release →
                                      using the real app   student result
                                      wiring               

  S08-T09           P2                Make default test    No silent skips in
                                      script run           the documented full
                                      PostgreSQL tests or  test command
                                      fail loudly when DB  
                                      config is absent     

  S08-T10           P2                Add password minimum Short password
                                      and login throttling rejected; repeated
                                                           failures
                                                           rate-limited

  S08-T11           P2                Preserve UTF-8       Non-ASCII filename
                                      filenames through    round-trips
                                      upload and download  correctly

  S08-T12           P2                Decide and implement Old accepted version
                                      receipts for         receipt returns an
                                      superseded versions  explicit superseded
                                                           status if policy
                                                           approves

  S08-T13           P2                Clarify and          Student sees agreed
                                      implement zero for   missing-submission
                                      assignments with no  result after
                                      submissions          deadline

  S08-T14           P2                Serve production     Build and
                                      frontend build from  single-origin
                                      Express and document production smoke
                                      production setup     test pass

  S08-T15           P2, conditional   Implement rubric     Only after explicit
                                      templates (FR-20)    scope approval;
                                                           separate migration
                                                           and ownership tests

  S08-T16           P2, conditional   Implement CSV export Only after
                                      and student identity identity/scope
                                      fields (FR-21)       decisions; protect
                                                           against CSV formula
                                                           injection

  S08-T17           P3                Reconcile rosters,   Removed-student
                                      status labels,       roster and
                                      totals, and refresh  decimal-total
                                      controls             regression tests

  S08-T18           P3                Security/error       Header and
                                      hardening: headers,  expired-session
                                      `x-powered-by`,      tests
                                      session maxAge,      
                                      expired-session UI,  
                                      JSON-limit message   

  S08-T19           P3                Reconcile docs and   Documentation
                                      record human review  matches actual Git
                                      decisions            state; slice reviews
                                                           recorded

  S08-T20           P3                Measure              Record measured
                                      NFR-01/NFR-02 and    pass/fail/not-run
                                      complete browser     honestly
                                      walkthrough          
  -----------------------------------------------------------------------------

### Suggested cut line from the audit

-   **T01--T05:** minimum work to make the local demonstration
    trustworthy.
-   **T06--T14:** make the project more defensible through diagnostics,
    testing, security, and deployment preparation.
-   **T15--T16:** conditional on formal scope decisions.
-   **T17--T20:** polish, documentation, measurement, and acceptance
    evidence.

------------------------------------------------------------------------

## 11. Human verification checklist

The following items cannot be signed off by code inspection alone:

### Environment and tests

-   [ ] Run `npm ci` in backend and frontend.
-   [ ] Run the complete backend test command on the team's machine and
    confirm the actual pass/fail/skip count.
-   [ ] Run the frontend production build.
-   [ ] Apply migrations to the team's existing development database.
-   [ ] If the archive containing `backend/.env` was shared, rotate the
    database password and `SESSION_SECRET`.

### Real AI workflow

-   [ ] Configure a valid `GEMINI_API_KEY` and confirm the selected
    `GEMINI_MODEL`.
-   [ ] Use synthetic data only unless privacy approval is recorded.
-   [ ] Confirm a synthetic PDF reaches `ready_for_review`.
-   [ ] Confirm a synthetic DOCX reaches `ready_for_review`.
-   [ ] Separately verify legacy DOC, scanned PDF, and empty/unreadable
    document behavior.

### Browser workflow

-   [ ] Teacher/student registration, login, refresh, logout, and
    back-button behavior.
-   [ ] Classroom create, join, leave, member removal, and join-code
    regeneration.
-   [ ] Assignment create/edit, rubric replacement, and rubric-lock
    behavior.
-   [ ] Upload, resubmit, receipt download, and late-upload rejection.
-   [ ] AI suggestion controls, manual editing, save, review, and
    re-review behavior.
-   [ ] Release confirmation and student visibility before/after
    release.
-   [ ] Non-submitter result behavior.
-   [ ] Post-release mark edit and refreshed student result.
-   [ ] Verify a second teacher/student cannot access another user's
    classroom, files, or results.

### Security, performance and acceptance

-   [ ] Verify session cookie attributes over real HTTPS.
-   [ ] Test upload from Firefox and a machine without Microsoft Office.
-   [ ] Measure page-action response time for NFR-01.
-   [ ] Submit 30 synthetic documents and measure NFR-02.
-   [ ] Record explicit Accept / Revise / Reject decisions for S01, S02,
    S04, S05, S07, and teammate review for S06.
-   [ ] Compare the PRD with original client-validated requirements and
    actual TA notes.
-   [ ] Confirm the contribution log with all group members.

------------------------------------------------------------------------

## 12. Recommended immediate execution order

Do not ask an AI coding agent to "fix everything" in one pass. Use
controlled, reviewable tasks:

1.  **Protect credentials first:** verify whether the uploaded ZIP
    included a real `.env`; rotate exposed secrets if it was shared
    beyond a trusted local environment.
2.  Verify current Git branch, clean working tree, and backup/commit
    state.
3.  Reinstall dependencies from lockfiles and reproduce the backend test
    results.
4.  Resolve the deadline-edit policy, then fix and test **ASG-01 (P0)**
    before other feature work.
5.  Fix production proxy cookie handling (**DEP-01**) and prove it with
    a targeted test.
6.  Implement safe AI retry (**AI-01**) and verify a real synthetic
    Gemini run.
7.  Add cross-slice integration tests and make test scripts honest about
    skips.
8.  Resolve remaining product decisions (FR-20, FR-21, no-submission
    zero, superseded receipts, publishing).
9.  Complete browser acceptance, NFR measurements, documentation
    reconciliation, and human reviews.

Each task should be implemented on the S08 branch in a small change set,
tested, reviewed, and committed separately. Do not merge or mark a task
complete based only on an AI agent's claim.

------------------------------------------------------------------------

## 13. Final readiness assessment

  -----------------------------------------------------------------------
  Area                    Audit status            Main concern
  ----------------------- ----------------------- -----------------------
  S01 Authentication      Partially complete      Weak password policy,
                                                  no login throttling,
                                                  human review pending

  S02 Classroom           Partially complete      SQL repository needs
                                                  direct testing; human
                                                  review pending

  S03 Assignment/Rubric   Partially complete      Deadline edits can
                                                  corrupt
                                                  submission/result
                                                  history

  S04 Submissions         Partially complete      UTF-8 filenames and
                                                  superseded receipts;
                                                  human review pending

  S05 AI Evaluation       Not verified            Dependencies missing in
                                                  audit environment; no
                                                  successful live AI run;
                                                  no retry

  S06 Teacher Review      Partially complete      Manual path works; AI
                                                  suggestion controls and
                                                  teammate review pending

  S07 Results Release     Partially complete      Deadline bug can
                                                  corrupt released
                                                  results; browser
                                                  acceptance pending

  S08 Integration         Incomplete              Roadmap of 20 tasks;
                                                  implementation not yet
                                                  audited as complete

  Database                Partially complete      No migration ledger;
                                                  existing-database
                                                  upgrade not verified

  Security                Partially complete      High password/login
                                                  weakness and production
                                                  hardening gaps

  Testing                 Partially complete      59/61 in full run;
                                                  default script skips
                                                  eight DB tests; no
                                                  frontend/E2E suite

  Deployment              Not ready               Proxy cookie, frontend
                                                  serving, persistent
                                                  storage and production
                                                  docs

  Documentation           Needs reconciliation    Plan and architecture
                                                  docs disagree with
                                                  actual
                                                  implementation/Git
                                                  state
  -----------------------------------------------------------------------

**Bottom line:** the core application and manual-grading path are real,
and the architecture should be preserved. The first priority is the P0
deadline/data-integrity defect. Then make dependencies and the AI path
work reliably, add recovery and end-to-end tests, and complete
human/browser verification. FR-20 and FR-21 require an explicit scope
decision rather than being silently absorbed into S08.

------------------------------------------------------------------------

## Source note

This Markdown document is a project-facing summary of the 43-page Claude
Max engineering audit dated 23 November 2026. Keep the original PDF
alongside this file as the detailed audit record. Where this summary
says "the audit reports," verify the current code and environment before
implementation.
