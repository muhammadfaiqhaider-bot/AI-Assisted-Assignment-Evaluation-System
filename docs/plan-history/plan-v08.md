# Development Plan

**Project:** AI-Assisted Rubric-Based Assignment Evaluation System
**Plan version:** v08
**Position:** S04 Submission Management implementation on branch `s04-submission-management`

## S04 — Submission Management

### Scope

S04 adds:

- Validated student file submissions
- Resubmission and latest-submission selection
- Private local file storage
- Submission metadata in PostgreSQL
- Rubric locking through the existing `assignments.rubric_locked_at` field
- Teacher submission rosters
- Authorized file and receipt downloads

S04 does not include AI evaluation, Gemini calls, document extraction,
teacher marking, result release, or later-slice functionality.

### Database

Migration `004_create_s04_submissions.sql` creates the `submissions` table.
It references `assignments(id)` and `users(id)` with `ON DELETE RESTRICT`.
Accepted submissions are protected by a partial unique index.

### API

The implementation uses the existing nested classroom/assignment routes:

- `POST /api/classrooms/:classroomId/assignments/:assignmentId/submissions`
- `GET /api/classrooms/:classroomId/assignments/:assignmentId/submissions/me`
- `GET /api/classrooms/:classroomId/assignments/:assignmentId/submissions`
- `GET /api/classrooms/:classroomId/assignments/:assignmentId/submissions/:submissionId/download`
- `GET /api/classrooms/:classroomId/assignments/:assignmentId/submissions/:submissionId/receipt`

### Status

Implementation complete; final browser upload testing and human review remain
outside the verified automated test evidence.
