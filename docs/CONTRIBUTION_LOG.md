# Group Contribution Log

**Project:** AI-Assisted Rubric-Based Assignment Evaluation System
**Group:** SE-3B
**Covers:** Deliverable 3 (context) and Deliverable 4 (implementation)

Slice attribution in this log is taken from the Git history of the
repository (author of each commit) and from
[workflow-evidence.md](./workflow-evidence.md). Git author names map to
members as follows:

| Git author | Member |
|---|---|
| `muhammadfaiqhaider-bot`, `Muhammad Faiq Haider` | Muhammad Faiq Haider (25i-3073) |
| `Ahmed Shahbaz`, `ahmedshahbaz-9` | Ahmed Shahbaz (25i-2089) |
| `CheemaWithoutTheSpot` | Cheema Murtaza (25i-3125) |

## 1. Deliverable 4 — slices, AI interactions, decisions, fixes, integration

### Muhammad Faiq Haider (25i-3073)

| Area | Contribution | Evidence |
|---|---|---|
| Slices led | S01 Registration and login; S04 Submission management; S08 Integration and final quality | Commits `9b82f50`, `32301fb`; `608a03c`, `54378a2`; `39979ff`, `062d80f`, `693a9fa` |
| AI interactions | Copilot agent sessions for S01 and S04; Claude for the S08 audit and fix batches | `workflow-evidence.md` S01, S04, S08 |
| Decisions | Returned the S01 plan for revision before coding (v02–v04); four S08 scope decisions (deadline policy, automatic zero, receipts, FR-20/FR-21) | `plan-history/plan-v02.md` to `plan-v04.md`; `S08_ENGINEERING_AUDIT.md` section 1 |
| Fixes | Nine S04 audit fixes; classroom-join origin bug; colour-sensitive test assertion | `54378a2`, `d4feedf`, `1d14fd8`, `693a9fa` |
| Integration | Repository, folder structure and database setup; merged S04; committed S08 to `main` | `6b7e877`, `5088a39`, `cc16161`, `aed0104`, `062d80f` |
| Planning and docs | Created `plan.md` and its first versions; final test packs for S01, S02, S04, S05, S07, S08 | `a0acc92`, `c4cc5be`, `f69b478`, `ad593b6`, `a93e5b9` |

### Ahmed Shahbaz (25i-2089)

| Area | Contribution | Evidence |
|---|---|---|
| Slices led | S03 Assignment and rubric management; S06 Teacher review | Commits `a68556c`, `0205a4e`; `86736c8`, `83f3637`, `67c78bc`, `df765f3` |
| AI interactions | GitHub Copilot for S03 and S06; Claude as a separate reviewer of diffs and test output in S06 | `workflow-evidence.md` S03, S06 |
| Decisions | S03 proposal: Revise with six changes, then Accept. S06: Revise on Stage A and Stage B, Approve with changes on Stage C | `workflow-evidence.md` S03, S06 |
| Fixes | Student rubric display and deadline time zone (S03); invalid locking query, error codes, database-calculated total, per-route authentication, inline validation messages (S06) | `0205a4e`, `86736c8`, `83f3637`, `df765f3` |
| Integration | Opened and merged pull request #1 (S03) and pull request #2 (S06) | `ff341f5`, `150109b` |
| Testing and docs | S03 browser checks; S06 test report with before-and-after screenshots; plan v06, v07, v12 | `final-testing/Slice06 Test and Slice 03.pdf`, `2738742`, `beccd62`, `3f0fce0` |

### Cheema Murtaza (25i-3125)

| Area | Contribution | Evidence |
|---|---|---|
| Slices led | S02 Classroom management; S05 AI evaluation pipeline; S07 Final results and release | Commits `8edd500`, `5933959`; `227e7b9`, `aeb02a5`, `9d7c335`, `7e7f62b`; `c71a298` |
| AI interactions | Copilot agent sessions for S02, S05 and S07 | `workflow-evidence.md` S02, S05, S07 |
| Decisions | Rejected the duplicated worker path and the unreliable deadline test in S05; moved the no-submission check ahead of the deadline gate in S07 | `workflow-evidence.md` S05, S07 |
| Fixes | Gemini model 404 diagnosed and corrected; stale SQL alias and check order in S07 | `9d7c335`, `c71a298` |
| Integration | Committed S02, S05 and S07 to `main` | Same commits |
| Testing and docs | Live local smoke test of the evaluation status endpoint; plan v05, v09–v11, v13 | `testing-evidence.md` S05 manual smoke test |

## 2. Deliverable 3 — context documents

| Member | Lead area | Artefacts |
|---|---|---|
| Muhammad Faiq Haider | Requirements analysis, PRD refinement, client feedback | `PRD.md` |
| Ahmed Shahbaz | Architecture design, ADRs, backend structure, API design | `architecture.md`, `ADRs.md` |
| Cheema Murtaza | Agent instructions, AI validation, testing strategy, consistency review | `AGENTS.md`, `AI_VALIDATION.md` |

## 3. Shared contributions

All three members took part in:

- discussing and refining requirements and scope;
- reviewing architecture alternatives and approving the five ADRs;
- reviewing plan changes between slices;
- preparing the final report and the demonstration.

## 4. Commit activity

86 commits between 2026-11-20 and 2026-11-26. This count includes automatic
checkpoint commits created by the agent host during S04 and S08 sessions
(messages beginning "Agent host session"), which are recorded under the
account of the member running the session.

| Git author (combined per member) | Commits |
|---|---|
| Muhammad Faiq Haider | 61 |
| Ahmed Shahbaz | 18 |
| Cheema Murtaza | 7 |

Commit counts are not a measure of contribution: S05 and S07 were each
delivered in a small number of large commits.

## 5. Member confirmation

Each member confirms that this log fairly represents their participation.

| Member | Confirmed (name) | Date |
|---|---|---|
| Muhammad Faiq Haider (25i-3073) | | |
| Ahmed Shahbaz (25i-2089) | | |
| Cheema Murtaza (25i-3125) | | |
