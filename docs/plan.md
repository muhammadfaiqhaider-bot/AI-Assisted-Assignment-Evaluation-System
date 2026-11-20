# Development Plan

**Project:** AI-Assisted Rubric-Based Assignment Evaluation System  
**Plan version:** v01  
**Position:** Initial roadmap, prepared before Slice 01 implementation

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

| ID | Slice | Main outcome | Initial status |
|---|---|---|---|
| S01 | Registration and Login | Users can register, log in, access role-appropriate pages and log out. | Not Started |
| S02 | Classroom Management | Teachers create classrooms and students join through classroom codes. | Not Started |
| S03 | Assignment and Rubric Management | Teachers create assignments, define rubrics and manage assignment details. | Not Started |
| S04 | Student Submission | Students submit supported documents before the deadline. | Not Started |
| S05 | AI Evaluation Pipeline | Documents are extracted, evaluated against rubrics and results are stored. | Not Started |
| S06 | Teacher Review | Teachers inspect AI suggestions, explanations and edit marks. | Not Started |
| S07 | Final Results and Release | Teachers confirm results and students access released marks. | Not Started |
| S08 | Integration and Final Quality | Complete integration, error handling, testing, documentation and deployment preparation. | Not Started |

## D. Slice tracking

The initial criteria below are planning statements, not claims that any
functionality exists. Refine and agree the detailed acceptance criteria and
tests before asking AI to implement each slice. All member assignments
remain **TBD** until confirmed by the group.

### S01 — Registration and Login

- **Objective:** Allow teacher and student accounts to register and
  authenticate, with role-appropriate access and logout.
- **Responsible member:** TBD — group confirmation needed.
- **Acceptance criteria (initial):**
  - Valid teacher and student registration are supported.
  - Duplicate-email and missing/invalid-input registration attempts are
    rejected appropriately.
  - Passwords are stored as hashes, not plaintext.
  - Valid credentials allow login; incorrect credentials do not.
  - Access follows the authenticated user's role; protected endpoints
    reject unauthenticated requests.
  - Logout ends the session, and that session can no longer be used.
- **Testing approach:** Focused validation and authentication tests,
  including the proposed cases in [testing-evidence.md](./testing-evidence.md).
- **HITL/AFK decision:** TBD; decide and document before implementation.
- **Current status:** Not Started.
- **Major dependencies:** None identified for the initial roadmap.
- **Integration status:** Not Started.

### S02 — Classroom Management

- **Objective:** Enable teacher-owned classroom creation and student joining
  using classroom codes.
- **Responsible member:** TBD — group confirmation needed.
- **Acceptance criteria (initial):** Teachers can create and manage
  classrooms; students can join with a valid code; invalid codes are
  rejected; access respects classroom membership and ownership.
- **Testing approach:** Service and API tests for creation, joining, invalid
  codes, membership and ownership.
- **HITL/AFK decision:** TBD; decide and document before implementation.
- **Current status:** Not Started.
- **Major dependencies:** S01.
- **Integration status:** Not Started.

### S03 — Assignment and Rubric Management

- **Objective:** Let teachers manage classroom assignments and define
  rubric criteria.
- **Responsible member:** TBD — group confirmation needed.
- **Acceptance criteria (initial):** Authorized teachers can create
  assignments and define criteria and maximum marks; assignment ownership
  and rubric constraints are enforced.
- **Testing approach:** Validation, service and API tests for assignment
  ownership and rubric rules.
- **HITL/AFK decision:** TBD; decide and document before implementation.
- **Current status:** Not Started.
- **Major dependencies:** S01, S02.
- **Integration status:** Not Started.

### S04 — Student Submission

- **Objective:** Allow students to submit supported documents for an
  assignment before its deadline.
- **Responsible member:** TBD — group confirmation needed.
- **Acceptance criteria (initial):** Authorized students can submit an
  accepted file before the deadline; unsupported or late submissions are
  rejected; files remain private and submission metadata is recorded.
- **Testing approach:** API and integration tests for access, file
  validation, deadline handling and metadata persistence.
- **HITL/AFK decision:** TBD; decide and document before implementation.
- **Current status:** Not Started.
- **Major dependencies:** S01, S02, S03.
- **Integration status:** Not Started.

### S05 — AI Evaluation Pipeline

- **Objective:** Extract document text locally and produce validated,
  rubric-based AI suggestions stored for teacher review.
- **Responsible member:** TBD — group confirmation needed.
- **Acceptance criteria (initial):** Eligible submissions can be processed;
  extracted text and rubric information are used for AI evaluation; results
  are validated and recorded; failures are visible for follow-up. Original
  uploaded documents are not sent to the AI provider.
- **Testing approach:** Unit and worker/integration tests with mocked AI
  responses, extraction cases, invalid output and failure handling.
- **HITL/AFK decision:** TBD; decide and document before implementation.
- **Current status:** Not Started.
- **Major dependencies:** S03, S04.
- **Integration status:** Not Started.

### S06 — Teacher Review

- **Objective:** Enable teachers to inspect AI suggestions and explanations
  and edit marks.
- **Responsible member:** TBD — group confirmation needed.
- **Acceptance criteria (initial):** Authorized teachers can view
  criterion-level suggestions and edit marks; students cannot access AI
  explanations or suggestions.
- **Testing approach:** Service/API and UI tests for teacher permissions,
  mark validation and student access restrictions.
- **HITL/AFK decision:** TBD; decide and document before implementation.
- **Current status:** Not Started.
- **Major dependencies:** S03, S05.
- **Integration status:** Not Started.

### S07 — Final Results and Release

- **Objective:** Let teachers confirm final results and students view
  released marks.
- **Responsible member:** TBD — group confirmation needed.
- **Acceptance criteria (initial):** Teachers can release results only
  after applicable submitted work is resolved; students can view final
  marks after release and cannot view them before release.
- **Testing approach:** Integration and access-control tests for release
  gating and student result visibility.
- **HITL/AFK decision:** TBD; decide and document before implementation.
- **Current status:** Not Started.
- **Major dependencies:** S06.
- **Integration status:** Not Started.

### S08 — Integration and Final Quality

- **Objective:** Integrate the completed slices and prepare the system for
  final demonstration/deployment.
- **Responsible member:** TBD — group confirmation needed.
- **Acceptance criteria (initial):** Integrated workflows are verified;
  relevant error handling, testing and documentation are reviewed; agreed
  deployment preparation is recorded.
- **Testing approach:** End-to-end and regression tests across integrated
  workflows; record results and unresolved issues.
- **HITL/AFK decision:** TBD; decide and document before implementation.
- **Current status:** Not Started.
- **Major dependencies:** S01–S07.
- **Integration status:** Not Started.

## E. Current development position

- We are preparing documentation before implementation.
- The next planned implementation is **S01: Registration and Login**.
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

The initial pre-S01 snapshot is [plan-v01.md](./plan-history/plan-v01.md).
Keep versioned snapshots as historical records; do not overwrite an existing
snapshot. For a meaningful future plan change, create a new versioned
snapshot and keep this file as the latest living plan.
