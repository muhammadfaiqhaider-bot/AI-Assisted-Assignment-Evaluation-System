# S08 Engineering Audit — Findings and Resolution

**Project:** AI-Assisted Rubric-Based Assignment Evaluation System
**Audit date:** 2026-11-23 (inspection only, at commit `c71a298`)
**Resolution date:** 2026-11-23, working tree of `s08-final-slice`, **not committed**

This file summarises the S08 audit and records what was done about each
task. Statuses describe what was actually executed. Nothing here has had
human review.

## 1. Scope decisions made by the project owner

| # | Question | Decision |
|---|---|---|
| 1 | Deadline edits (ASG-01) | Free until the first submission; then extension only, and only while the deadline has not passed; frozen after results are released |
| 2 | Nobody submitted (RES-01) | Students see "No submission, 0" automatically after the deadline; no teacher confirmation |
| 3 | Superseded versions (SUB-02) | Every version keeps a receipt for its owner and the teacher; file download stays latest-only |
| 4 | FR-20 and FR-21 | Both in scope. CSV uses email address (as the name) and account ID |

## 2. Task checklist

| Task | Finding | Status | What was done |
|---|---|---|---|
| S08-T01 | ENV-01 missing extraction packages | Resolved | `package.json` and lockfile were already correct; the delivered install was stale. `npm ci` installs all three packages. `server.js` now refuses to start with a clear message if one is missing |
| S08-T02 | ASG-01 deadline edits corrupt results | Resolved | Deadline rule enforced inside the assignment row lock (`assignmentRepository.update`). Student result endpoint no longer throws when a final result is missing. Regression tests cover before submissions, after submissions, after the deadline and after release |
| S08-T03 | DEP-01 no cookie behind HTTPS proxy | Resolved | `TRUST_PROXY_HOPS` (default 0 = trust nothing). Test proves: no cookie with 0, Secure cookie with 1 |
| S08-T04 | AI-01 failed jobs cannot be retried | Resolved | `POST .../evaluations/:submissionId/retry` and a "Retry AI evaluation" button. Refused for superseded, reviewed or released work and for other teachers. Same job row is reused; `retry_count` and `last_retried_at` record history |
| S08-T05 | AI-05 live Gemini verification | **Blocked** | No API key was available. Model code `gemini-3.5-flash-lite` is listed as stable in Google's Gemini API documentation. The deprecated `temperature` parameter was removed from the request per Google's migration guide. No live call was made |
| S08-T06 | AI-03 hidden extraction causes | Resolved | Parser failures are logged server-side (parser message only, never document text). A missing package becomes `EXTRACTION_DEPENDENCY_MISSING` instead of `DOCUMENT_UNREADABLE` |
| S08-T07 | AI-02 / AI-04 backoff and prompt | Resolved (mock-verified) | `Retry-After` honoured (capped at 10 min); rate limits wait 30 s then 60 s; other temporary failures 2 s then 4 s; attempt limit unchanged at 3. Prompt states the two-decimal and maximum rules; a precision-only violation is retried; backend validation unchanged |
| S08-T08 | No cross-slice test | Resolved | `backend/test/s08Workflow.test.js` drives the real `app.js` with real sessions and CSRF through the whole workflow, with authorisation, deadline, invalid-file, resubmission and AI-failure scenarios |
| S08-T09 | Default test script skipped database tests | Resolved | `npm test` runs through `scripts/run-tests.js`, which exits with an explanation when configuration is missing. `npm run test:unit` is the explicit no-database subset |
| S08-T10 | SEC-01 passwords and throttling | Resolved | 8-character minimum at registration; 5 failed sign-ins per account and address (50 per address) per 10 minutes return 429; unknown and wrong-password responses are identical and both perform a hash verification |
| S08-T11 | SUB-01 non-ASCII filenames | Resolved at API level | Multipart names parsed as UTF-8; downloads send `filename*=UTF-8''...` with an ASCII fallback; C1 control characters rejected. The name a real browser saves could not be checked in headless Chrome |
| S08-T12 | SUB-02 receipts for old versions | Resolved | Receipt available for every version; version list endpoint and UI; downloads and evaluation remain latest-only |
| S08-T13 | RES-01 no submissions | Resolved | Automatic zero after the deadline; teacher panel explains it |
| S08-T14 | DEP-02 / DEP-03 deployment | Resolved in code and docs | `SERVE_FRONTEND=true` serves the build on the same origin (verified in a browser). Storage persistence and host limitations documented. No real hosting was attempted |
| S08-T15 | FR-20 rubric templates | Implemented | Migration 008, `/api/rubric-templates`, UI in the assignment form. Template changes do not alter assignments (tested) |
| S08-T16 | FR-21 CSV export | Implemented | Owner-only, 409 before release, formula-injection protection, one row per roster student |
| S08-T17 | Frontend correctness | Resolved | Status labels, refresh button and polling, duplicate detail requests removed, exact totals, expired-session redirect, upload error guard, student file download, result states, consistent teacher rosters |
| S08-T18 | Hardening | Resolved | Security headers, no `X-Powered-By`, 8-hour sliding session, 100 kB JSON limit with a clear message, stack traces in server logs, single user lookup per request |
| S08-T19 | Documentation | Resolved | README, `.env.example`, `plan.md` (v14), `architecture.md`, this file, evidence files |
| S08-T20 | Performance | Partly verified | Local measurements recorded below. NFR-02 measured with a simulated 3-second provider only |

## 3. Not resolved, blocked or deliberately left

- **Live Gemini evaluation:** not run (no key). Until a human runs one, FR-12 is verified with mocks only.
- **NFR-02 with the real provider:** not measured.
- **Human review:** none recorded for S08; S01, S02, S04, S05, S07 and teammate review of S06 are still pending.
- **Human browser walkthrough:** replaced here by one scripted headless-Chrome run; not a substitute for a person.
- **Legacy `.doc` extraction with a real file:** not tested (parser dispatch only).
- **Left as is, by design or low value:** no migrations ledger (DB-01); attempt limit fixed at 3 by a database check (DB-02); open Teacher self-registration (SEC-05); registration still answers 409 for an existing email; DOCX decompression limit covers two entries only (SEC-08); duplicated ID helpers in services (BE-06); single large `ClassroomsPage.jsx`; no automated frontend tests (TST-06).
- **Credentials to rotate:** the archive shared for the audit contained `backend/.env`. Replace `SESSION_SECRET` and the password of the PostgreSQL role in `DATABASE_URL` before any shared or deployed use. No Gemini key was present in that file.

## 4. Database migration

`008_create_s08_templates_and_retries.sql` (new, additive, idempotent): adds
`evaluation_jobs.retry_count` and `last_retried_at`; creates
`rubric_templates` and `rubric_template_criteria`. No existing migration was
modified. Verified by applying 001–008 twice to an empty database (15 tables).

## 5. Verification performed (Linux, Node 22.23.5, PostgreSQL 16.15)

| Check | Result |
|---|---|
| `npm ci` in `backend` and `frontend` from lockfiles | Passed, 0 vulnerabilities reported |
| Migrations 001–008 on an empty database, twice | Passed |
| `npm run test:backend` on that fresh database | 71 tests: 71 passed, 0 failed, 0 skipped |
| `npm run test:backend:unit` without a database | 56 tests: 44 passed, 0 failed, 12 skipped |
| `npm run test:backend` with no configuration | Exits 1 with an explanation |
| `npm run build:frontend` | Passed (49 modules) |
| Backend start with `SERVE_FRONTEND=true`, headless Chrome run of teacher and student flows | Passed; no page errors |
| Live Gemini call | Not run |
| HTTPS on a real host | Not run (proxy behaviour simulated with `X-Forwarded-Proto`) |

Headless browser run covered: registration (short password blocked), sign-in,
classroom, rubric template save, assignment, join, upload with a non-ASCII
name, version list, failed evaluation shown with its reason, retry button,
manual marks, mark reviewed, release, CSV download, refused deadline edit
after release, student result, student file download, expired-session
redirect. The deadline was moved into the past directly in the throwaway
database to avoid waiting.

## 6. Performance measurements (local machine, small data)

- Browser actions (sign-in, page loads, create, join, upload, save, release): 67–309 ms each.
- 30 uploads (PDF and DOCX, real upload route): median 13 ms, maximum 25 ms.
- 30 submissions through real extraction and the real worker with a mock provider that waits 3 s per call, concurrency 2: all 30 reached `ready_for_review` in 45.7 s.
- Teacher read endpoints with 30 students: 5–16 ms each.

These show the application itself is far inside NFR-01 and adds little to
NFR-02. They do **not** show that NFR-02 holds with Gemini's free-tier rate
limits; with a per-minute request limit, throughput is bounded by that limit
and by the 30 s / 60 s backoff.

## 7. Readiness

**Ready for controlled university demonstration**, on the condition that a
team member first runs one live Gemini evaluation with the demo key and
synthetic documents. Without that, only manual grading and the retry path
are demonstrated to work.

**Not ready for production deployment:** no real hosting test, single
instance, local file storage, no password reset, no human security review.
