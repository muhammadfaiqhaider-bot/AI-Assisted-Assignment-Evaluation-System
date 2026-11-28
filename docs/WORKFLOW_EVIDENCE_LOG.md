# Workflow Evidence Log

**Project:** AI-Assisted Rubric-Based Assignment Evaluation System
**Group:** SE-3B — Muhammad Faiq Haider (25i-3073), Ahmed Shahbaz (25i-2089), Cheema Murtaza (25i-3125)
**Deliverable:** 4 — AI-Native Development and Final Product

This is the concise per-slice log required by Deliverable 4. It is an index
over evidence that was recorded while each slice was built:

- full narrative per slice: [workflow-evidence.md](./workflow-evidence.md)
- test results: [testing-evidence.md](./testing-evidence.md) and [final-testing/](./final-testing/)
- plan versions: [plan-history/](./plan-history/)
- S08 audit: [S08_ENGINEERING_AUDIT.md](./S08_ENGINEERING_AUDIT.md)
- commits and pull requests: Git history of this repository

Nothing in this log is new evidence. Where the underlying record does not
contain something (for example a separate teammate sign-off), this log says
so instead of filling the gap.

## 1. Summary

| Slice | Requirements | Lead | Mode | Human decision | Plan | Integration |
|---|---|---|---|---|---|---|
| S01 Registration and login | FR-01, NFR-03 | Muhammad Faiq Haider | HITL | Plan: Revise (x2). Implementation: integrated by lead | v04 | On `main` |
| S02 Classroom management | FR-02, FR-03 | Cheema Murtaza | HITL | Revised during implementation; integrated by lead | v05 | On `main` |
| S03 Assignment and rubric | FR-04, FR-05, FR-06 | Ahmed Shahbaz | HITL | Proposal: Revise. Implementation: **Accept** | v06, v07 | PR #1 merged |
| S04 Submission management | FR-07, FR-08, FR-09 | Muhammad Faiq Haider | HITL | Revise (9 audit fixes); merged by lead | v08 | Merged to `main` |
| S05 AI evaluation pipeline | FR-11, FR-12, FR-13, FR-14, NFR-04 | Cheema Murtaza | HITL | Two outputs Rejected and revised; integrated by lead | v09–v11 | On `main` |
| S06 Teacher review | FR-15, FR-16 | Ahmed Shahbaz | HITL | Stage A: Revise then **Accept**. Stage B: Revise then Accept. Stage C: Approve with changes | v12 | PR #2 merged |
| S07 Final results and release | FR-10, FR-17, FR-18, FR-19 | Cheema Murtaza | HITL | Revised twice from test results; integrated by lead | v13 | On `main` |
| S08 Integration and final quality | FR-20, FR-21, NFR-01 to NFR-05 | Muhammad Faiq Haider | HITL | Four owner scope decisions; committed by lead | v14, v15 | On `main` |

Leads are taken from the Git author of each slice's implementation commits.

An explicit Accept decision with reasons is recorded for S03 and S06. For
S01, S02, S04, S05, S07 and S08 the acceptance decision was made by the
slice lead when the work was integrated into `main`; a separate teammate
sign-off was not recorded.

## 2. Per-slice records

### S01 — Registration and Login

| Field | Record |
|---|---|
| Slice ID / requirements | S01 — FR-01; NFR-03; ADR-004 |
| Leading member | Muhammad Faiq Haider |
| Acceptance criteria | 21 criteria and the confirmed API contract in `plan.md` (S01) |
| HITL / AFK | HITL — authentication and session handling are security-sensitive |
| AI chat / task reference | Copilot agent in VS Code, S01 implementation session, 2026-11-20 |
| Important iterations | Plan section revised before coding (v02, v03, v04). Browser check showed the frontend had no React JSX transform; `@vitejs/plugin-react` added. Dependency audit reported a React Router advisory; upgraded to 7.18.6 |
| Test / check result | Auth suite 14 passed; frontend build passed; `npm audit` 0 vulnerabilities; browser checks for both roles, refresh, route guards and logout. HTTPS Secure-cookie check: Not Run locally (covered later by S08-E07) |
| Human decision | Documentation: **Revise** — limit origin validation to state-changing endpoints; move role-tampering tests to a later slice; snapshot the plan as v04. Implementation: integrated by the slice lead; separate sign-off not recorded |
| Major issue / change | Missing JSX transform; React Router advisory |
| Plan version | v04 (baseline), status in v05 |
| Integration status | On `main` — commits `9b82f50`, `32301fb` |

### S02 — Classroom Management

| Field | Record |
|---|---|
| Slice ID / requirements | S02 — FR-02, FR-03; ADR-003, ADR-004 |
| Leading member | Cheema Murtaza |
| Acceptance criteria | 7 criteria in `plan.md` (S02) |
| HITL / AFK | HITL — classroom codes and membership control access to academic records |
| AI chat / task reference | Copilot agent in VS Code, S02 session, 2026-11-21 |
| Important iterations | Persistence, service, routes, UI and migration added. No local PostgreSQL was available, so tests used a test-only in-memory repository; the limitation was written into the evidence instead of being reported as a database pass |
| Test / check result | `classrooms.test.js` 8 passed, 0 failed; frontend build passed. PostgreSQL verification: Not Run at the time; covered from S04 onwards by full-suite runs with the database |
| Human decision | Revised during implementation (route, access-control and evidence checks); integrated by the slice lead; separate sign-off not recorded |
| Major issue / change | No database available in the agent environment |
| Plan version | v05 |
| Integration status | On `main` — commits `8edd500`, `5933959` |

### S03 — Assignment and Rubric Management

| Field | Record |
|---|---|
| Slice ID / requirements | S03 — FR-04, FR-05, FR-06 |
| Leading member | Ahmed Shahbaz |
| Acceptance criteria | 8 criteria in `plan.md` (S03) |
| HITL / AFK | HITL — ownership, atomic rubric updates and lock behaviour |
| AI chat / task reference | GitHub Copilot chat "Slice 03: Assignment and rubric management", 2026-11-21 |
| Important iterations | Proposal returned with six changes (row lock on rubric replace, real PostgreSQL tests, future deadline on create only, `NUMERIC(8,2)`, no cap on criteria, update API table). First test run hung on a cleanup bug. Human testing found: no way to add a second criterion; no student assignment view; "No rubric criteria" shown with a non-zero total; deadline shown in UTC |
| Test / check result | 4 assignment tests passed including PostgreSQL integration; S02 regression 8 passed; frontend build passed; 7 browser checks passed |
| Human decision | Proposal: **Revise**. Implementation: **Accept** — behaviour matched FR-04 to FR-06, checks passed, no unrequested features |
| Major issue / change | Student view and time-zone fix (`0205a4e`); rubric lock could not be shown end to end until S04 |
| Plan version | v06, v07 |
| Integration status | PR #1 merged to `main` on 2026-11-21 — commits `a68556c`, `0205a4e`, `beccd62` |

### S04 — Submission Management

| Field | Record |
|---|---|
| Slice ID / requirements | S04 — FR-07, FR-08, FR-09; NFR-03 |
| Leading member | Muhammad Faiq Haider |
| Acceptance criteria | In `plan.md` (S04): accepted types and size, late and malformed rejection, version retention, receipt, latest-only selection, private files |
| HITL / AFK | HITL — file handling and access to student work |
| AI chat / task reference | Copilot agent in VS Code, S04 session, 2026-11-22 |
| Important iterations | First implementation reviewed; nine fixes followed: public DTO without internal fields, deadline-aware eligibility, superseded downloads blocked, safe streaming, receipt independent of the file, authorization before file validation, transaction cleanup, stronger DOCX validation, startup reconciliation. Separate bug: joining a classroom failed for `127.0.0.1` versus `localhost` origins |
| Test / check result | `submissions.test.js` 9 passed with PostgreSQL; S01 14, S02 8, S03 4 passed; frontend build passed |
| Human decision | **Revise** (audit fixes), then merged by the slice lead; separate sign-off not recorded |
| Major issue / change | Internal fields exposed in responses; origin alias bug |
| Plan version | v08 |
| Integration status | Merged to `main` — commits `608a03c`, `54378a2`, `d4feedf`, `1d14fd8`; merge `aed0104` |

### S05 — AI Evaluation Pipeline

| Field | Record |
|---|---|
| Slice ID / requirements | S05 — FR-11, FR-12, FR-13, FR-14; NFR-04; ADR-001, ADR-002 |
| Leading member | Cheema Murtaza |
| Acceptance criteria | 9 criteria in `plan.md` (S05) |
| HITL / AFK | HITL — AI marks are consequential; worker recovery and stale-result protection need review |
| AI chat / task reference | Copilot agent in VS Code, S05 session, 2026-11-22 |
| Important iterations | Duplicated claimed-job path in the first worker scaffold removed. A stale-job test that moved the deadline backward was invalid, and a real-time version was flaky; both replaced with deterministic timestamps. Live call returned HTTP 404 for a deprecated model; default changed to `gemini-3.5-flash-lite` and `AI_MODEL_NOT_FOUND` added |
| Test / check result | S05 suite 15 passed; S04 regression 9 passed; full backend 51 passed, 0 skipped. Live local smoke check by the lead: HTTP 200, `ready_for_review` |
| Human decision | Duplicated worker path and the invalid test approach **Rejected** and revised; integrated by the slice lead; separate sign-off not recorded |
| Major issue / change | Provider model deprecation; ADR-002 unchanged (adapter isolated the fix) |
| Plan version | v09, v10, v11 |
| Integration status | On `main` — commits `227e7b9`, `aeb02a5`, `9d7c335`, `7e7f62b` |

### S06 — Teacher Review

| Field | Record |
|---|---|
| Slice ID / requirements | S06 — FR-15, FR-16 |
| Leading member | Ahmed Shahbaz |
| Acceptance criteria | 9 criteria in `plan.md` (S06) |
| HITL / AFK | HITL with a review gate after each of three stages — final marks are academic records |
| AI chat / task reference | Copilot agent in VS Code (Stage A, B, C prompts and the validation-fix prompt); Claude used separately to review diffs and test output |
| Important iterations | Stage A: 20 tests passed but all mocked the database; review found `FOR UPDATE` on the nullable side of a LEFT JOIN, wrong error codes, a total calculated in JavaScript. Real-database test then exposed a timestamp-precision bug. Stage B: agent run skipped database tests; authentication applied router-wide; negative tests missing. Stage C: plan approved with changes. Browser check: invalid marks gave no message |
| Test / check result | Full backend 57 passed after Stage A, 60 passed after Stage B, 0 skipped; frontend build passed; 11 browser checks passed, 2 not run. Report with screenshots: `final-testing/Slice06 Test and Slice 03.pdf` |
| Human decision | Stage A: **Revise** (six fixes), then **Accept**. Stage B: **Revise**, then Accept. Stage C: **Approve with changes** |
| Major issue / change | Invalid locking query; timestamp precision; inline validation added (`df765f3`) |
| Plan version | v12 |
| Integration status | PR #2 merged to `main` (merge `150109b`) — commits `86736c8`, `83f3637`, `67c78bc`, `df765f3` |

### S07 — Final Results and Release

| Field | Record |
|---|---|
| Slice ID / requirements | S07 — FR-10, FR-11 (no-submission state), FR-17, FR-18, FR-19 |
| Leading member | Cheema Murtaza |
| Acceptance criteria | 7 criteria in `plan.md` (S07) |
| HITL / AFK | HITL — publication of marks is consequential and needs an explicit teacher confirmation |
| AI chat / task reference | Copilot agent in VS Code, S07 session, 2026-11-23 |
| Important iterations | First PostgreSQL run exposed a stale `cm` alias after the roster was extended to students who had left. Same run showed the no-submission state checked after the deadline gate; order corrected. Concurrency test added for simultaneous release |
| Test / check result | Focused S06/S07 suite 10 passed; full backend 61 passed, 0 skipped; frontend build passed. Browser check of the release button: Not Run in S07; covered by the S08 scripted browser run |
| Human decision | Revised twice from test results; integrated by the slice lead; separate sign-off not recorded |
| Major issue / change | CSV export left out of S07 and moved to S08 |
| Plan version | v13 |
| Integration status | On `main` — commit `c71a298` |

### S08 — Integration and Final Quality

| Field | Record |
|---|---|
| Slice ID / requirements | S08 — FR-20, FR-21; hardening of FR-01, FR-04, FR-09, FR-10, FR-13; NFR-01 to NFR-05 |
| Leading member | Muhammad Faiq Haider |
| Acceptance criteria | 20-task checklist in `S08_ENGINEERING_AUDIT.md` |
| HITL / AFK | HITL — changes touch marks, deadlines, authentication and release. The owner made four scope decisions before any code changed; the agent then worked through batches and ran the full suite after each |
| AI chat / task reference | Claude; inspection-only audit at commit `c71a298`, then batched fixes, 2026-11-23 to 24 |
| Important iterations | Audit found, among others: deadline edits could corrupt results; failed AI jobs could not be retried; default test script skipped database tests; no cross-slice test. Fix batches: correctness, reliability, security and submissions, templates and CSV, frontend, deployment and docs. Afterwards a colour-sensitive test assertion was fixed (`693a9fa`) |
| Test / check result | Full backend 71 passed, 0 failed, 0 skipped on a fresh database; migrations 001–008 applied twice; frontend build passed; scripted headless browser run of teacher and student flows passed. Live Gemini call: Not Run in this verification |
| Human decision | Scope decisions: deadline policy; automatic zero when nobody submits; receipts for every version; FR-20 and FR-21 in scope. Committed by the slice lead; separate sign-off not recorded |
| Major issue / change | Deadline-edit policy; teacher retry; migration 008 |
| Plan version | v14 (audit resolution), v15 (final state) |
| Integration status | On `main` — commits `39979ff`, `062d80f`, `693a9fa` |

## 3. Revised or rejected AI outputs

| Slice | AI output | Why it was not accepted | What replaced it |
|---|---|---|---|
| S01 | Plan requiring an Origin header on `GET /api/auth/me` | A read-only request does not need it | Origin validation on state-changing endpoints only |
| S03 | Initial proposal | No row lock on rubric replace; no real-database tests; unapproved cap on criteria | Six required changes before coding |
| S03 | First UI | One criterion only; no student view; UTC deadline | Add/remove criterion controls; read-only student list; local time |
| S04 | First implementation | Internal fields in responses; superseded files downloadable; unsafe streaming | Nine audit fixes |
| S05 | Worker scaffold | Duplicated processing path | Single claim-and-process path with shutdown waiting |
| S05 | Stale-job test | Moved the deadline backward, invalidating its own fixture; then flaky on wall-clock time | Deterministic synthetic timestamps |
| S06 | Stage A tests | All mocked the database, so new SQL never ran | PostgreSQL-backed repository tests |
| S06 | `completeReview` query | `FOR UPDATE` over a LEFT JOIN is rejected by PostgreSQL | Lock the result row alone, read criteria separately |
| S06 | Router-wide authentication | Unknown URLs returned 401 instead of 404 | Authentication on each route |
| S06 | Review form | Invalid marks disabled Save with no explanation | Inline validation messages |
| S07 | Roster query | Stale alias after extending the roster | Corrected CTE alias |
| S08 | Agent pass counts in earlier slices | Database tests were silently skipped without configuration | `npm test` now stops with an explanation; skipped tests reported as skipped |

## 4. Context and artefact updates

| When | Artefact | Update |
|---|---|---|
| Before S01 | `PRD.md` | Provenance map, TA and group requirements separated, criteria cap removed (see `AI_VALIDATION.md`) |
| S01–S08 | `plan.md` | v01 to v15, each kept in `plan-history/` |
| S02, S05, S06, S07, S08 | `architecture.md` | Implemented-endpoint tables added per slice; extraction libraries, worker defaults and deadline rule documented |
| S05 | `README.md`, `.env.example` | Gemini model and key guidance; privacy note on the free tier |
| S08 | `README.md` | Environment variable table, S08 features, testing commands, deployment notes, known limitations |
| S08 | `S08_ENGINEERING_AUDIT.md` | Findings, owner decisions and resolution |
| All | `ADRs.md` | No ADR was changed; ADR-001 to ADR-005 held through implementation |

## 5. Branches and pull requests

| Branch | Slice | Result |
|---|---|---|
| `main` | S01, S02, integration | Head `2738742` |
| `feature/slice-03-assignment-rubric-management` | S03 | PR #1, merged 2026-11-21 |
| `s04-submission-management` | S04 | Merged (`aed0104`) |
| `s05-ai-evaluation` | S05 | On `main` |
| `s06-teacher-review` | S06 | PR #2, merged (`150109b`) |
| `s07-Final-Results-and-Release` | S07 | On `main` (`c71a298`) |
| `s08-final-slice` | S08 | On `main` (`062d80f`) |
