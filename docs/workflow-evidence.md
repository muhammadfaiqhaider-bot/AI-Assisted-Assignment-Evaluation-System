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

This planning record is updated before S01 implementation. No
implementation, AI implementation iteration, implementation review,
test result or integration is being claimed.

- **Date:** TBD — implementation date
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
  state-changing requests and validate origins on authentication endpoints.
  Backend authorization uses authenticated identity and the stored role,
  never client-supplied user IDs or role claims. API responses exclude
  passwords, password hashes, session IDs and session secrets. React
  restores auth state and presents role-appropriate pages; route guards are
  not security controls.
- **AI workflow mode:** HITL.
- **Reason for choosing the mode:** Authentication and session management
  are security-sensitive and require human inspection and approval.
- **AI tool used for implementation:** TBD.
- **AI task/prompt reference:** TBD
- **Important implementation iterations:** TBD — implementation has not
  started.
- **AI output accepted, revised or rejected:** TBD — no implementation
  output to review.
- **Human reviewer's implementation decision and reasoning:** TBD — no
  implementation review has occurred.
- **Tests performed:** TBD — not run; proposed cases remain Not Run.
- **Major issues discovered:** TBD
- **How those issues were resolved:** TBD
- **Plan version for S01:** v03; confirm the version used when S01
  implementation begins.
- **Integration and Git commit/PR reference:** TBD — no integration or
  commit/PR has occurred.
- **Final slice status:** Not Started
