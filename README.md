# AI-Assisted Rubric-Based Assignment Evaluation System

Teacher-led, rubric-based assignment evaluation with student classroom
membership and AI-assisted grading workflows.

## Development setup

### Prerequisites

- Node.js 20 or later and npm.
- A local PostgreSQL server and a development database.
- Visual Studio Code (optional; task shortcuts are included in `.vscode`).

### Configure and run

1. Install the project dependencies:

   ```powershell
   npm run install:backend
   npm run install:frontend
   ```

2. Copy the example environment file with PowerShell:

   ```powershell
   Copy-Item backend\.env.example backend\.env
   ```

   Set `DATABASE_URL` in `backend/.env` to
   your local PostgreSQL database, set `FRONTEND_ORIGIN` to
   `http://localhost:5173`, and replace `SESSION_SECRET` with a random
   value. Generate one with:

   ```powershell
   node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
   ```

   Keep `.env` files local; they are ignored by Git.

3. Configure Gemini for S05 in `backend/.env`:

   ```dotenv
   GEMINI_API_KEY=your-key-from-google-ai-studio
   GEMINI_MODEL=gemini-3.5-flash-lite
   ```

   Create a key in [Google AI Studio](https://aistudio.google.com/api-keys).
   Do not commit the key, put it in frontend code, or paste it into logs or
   chat. Restart the backend after changing the model or key. The S05
   adapter defaults to `gemini-3.5-flash-lite`; use a model currently
   available to your API key. A Gemini HTTP 404 is reported as
   `AI_MODEL_NOT_FOUND`.

   The Gemini 3.5 Flash-Lite Free tier currently lists free input/output
   tokens, subject to Google's availability and rate limits. Google's Free
   tier terms say submitted content may be used to improve its products.
   Use synthetic test documents only unless the team has reviewed and
   approved sending student work to the provider.

4. Create the development database in PostgreSQL, then apply the schema:

   ```powershell
   npm run migrate
   ```

5. Start the backend and frontend in separate VS Code terminals:

   ```powershell
   npm run dev:backend
   npm run dev:frontend
   ```

   Open the Vite URL shown in the frontend terminal (normally
   `http://localhost:5173`). The Vite development server proxies `/api`
   requests to `http://localhost:3000`; set `BACKEND_URL` if the backend
   listens elsewhere.

For S05's authenticated, teacher-only status endpoint, open the signed-in
teacher application and call
`GET /api/classrooms/:classroomId/assignments/:assignmentId/evaluations`
with real numeric IDs (replace the placeholders). It returns evaluation
statuses, not marks. There is no S05 evaluation panel in the frontend;
teacher review of suggested marks is part of S06. Jobs wait until the
assignment deadline has passed before the worker processes them.

S07 adds a teacher release control in the assignment's review panel after
the deadline and after every submitted student's marks are reviewed. Students
see only their own final marks in the assignment card after release. The
corresponding API endpoints are
`GET /api/classrooms/:classroomId/assignments/:assignmentId/results`,
`POST /api/classrooms/:classroomId/assignments/:assignmentId/results/release`,
and the student-only
`GET /api/classrooms/:classroomId/assignments/:assignmentId/results/me`.
The migration command applies every migration, currently 001 to 008.

The VS Code **Tasks: Run Task** menu provides matching dependency,
migration and development-server tasks. The server tasks can be run
together with **Start application**.

## Environment variables (`backend/.env`)

| Variable | Required | Purpose |
|---|---|---|
| `NODE_ENV` | yes | `development` locally, `production` when deployed (enables Secure cookies) |
| `PORT` | no | Backend port, default `3000` |
| `DATABASE_URL` | yes | PostgreSQL connection string (add `?sslmode=require` for hosted databases that need TLS) |
| `SESSION_SECRET` | yes | Long random value; never reuse one that has been shared |
| `FRONTEND_ORIGIN` | yes | Exact origin the browser uses, e.g. `http://localhost:5173` locally or the public `https://` URL in production |
| `GEMINI_API_KEY`, `GEMINI_MODEL` | for AI | Without a key every evaluation is flagged for manual grading (`AI_NOT_CONFIGURED`); a teacher can retry after the key is added |
| `SUBMISSION_STORAGE_DIR` | yes | Private folder for uploaded files; must be on persistent storage |
| `SUBMISSION_ORPHAN_GRACE_HOURS` | no | Age after which unreferenced files are removed at startup (default 24) |
| `EVALUATION_WORKER_CONCURRENCY`, `EVALUATION_POLL_INTERVAL_MS`, `EVALUATION_JOB_LEASE_MS` | no | Worker tuning (defaults 2, 5000, 300000) |
| `SESSION_MAX_AGE_HOURS` | no | Sliding session lifetime (default 8) |
| `TRUST_PROXY_HOPS` | production | `0` locally; `1` behind one HTTPS reverse proxy |
| `SERVE_FRONTEND` | production | `true` to serve `frontend/dist` from the backend |
| `TEST_DATABASE_URL` | no | Separate database for `npm test` |

Commands use npm and work the same in PowerShell, macOS and Linux shells
(use `cp backend/.env.example backend/.env` instead of `Copy-Item` outside
PowerShell). After pulling new code always run `npm run install:backend` and
`npm run install:frontend`: the backend refuses to start if the PDF, DOC or
DOCX extraction packages are missing.

## Features added in S08

- **Deadline rules.** A deadline can be changed freely until the first
  submission. After that it can only be moved later, and only while it has not
  yet passed. Once results are released it cannot change.
- **Retry AI evaluation.** In the review panel, a submission flagged
  "Error / Needs attention" has a *Retry AI evaluation* button (not available
  once it is marked reviewed or results are released).
- **Rubric templates (FR-20).** In the assignment form: *Save rubric as
  template*, *Start from a saved template*, *Update template*, *Delete
  template*. Templates are copied into assignments; changing a template never
  changes an existing assignment. API: `/api/rubric-templates`.
- **CSV export (FR-21).** After release, *Export results (CSV)* downloads
  assignment title, student name, student ID, final marks, maximum marks and
  submission status. Accounts store only an email address and an account ID,
  so the name column contains the email address. API:
  `GET /api/classrooms/:classroomId/assignments/:assignmentId/results/export`.
- **Receipts for every version.** Students see all their submitted versions
  and can download a receipt for each; only the latest file can be downloaded
  and only the latest is evaluated.
- **No submissions.** When the deadline passes and nobody submitted, students
  automatically see "No submission, 0"; no teacher confirmation is needed.
- **Sign-in protection.** Passwords need at least 8 characters; five failed
  sign-ins for one account from one address block further attempts for ten
  minutes.

## Testing

Run from the repository root:

| Command | What it runs |
|---|---|
| `npm run test:backend` | The complete backend suite, including every PostgreSQL-backed and end-to-end test. It stops with an explanation if `DATABASE_URL`, `SESSION_SECRET` or `FRONTEND_ORIGIN` is missing, instead of skipping tests |
| `npm run test:backend:unit` | The test files that can run without a database; their database-backed cases are reported as skipped, never as passed. `auth.test.js` always needs the database and is not included |
| `npm run build:frontend` | Frontend production build |

The database tests create and delete their own rows, but they run the
evaluation worker, so prefer a separate database: set `TEST_DATABASE_URL` in
`backend/.env`. Gemini is never called by automated tests. There are no
automated frontend tests.

## Production deployment (single process, same origin)

The supported layout is one Node process that serves both the API and the
built frontend, plus one PostgreSQL database.

1. `npm run install:backend`, `npm run install:frontend`, `npm run build:frontend`.
2. Set in the backend environment: `NODE_ENV=production`, `SERVE_FRONTEND=true`,
   `FRONTEND_ORIGIN=https://your-public-host`, `TRUST_PROXY_HOPS=1` (when an
   HTTPS reverse proxy or platform router is in front), a new `SESSION_SECRET`,
   `DATABASE_URL`, `GEMINI_API_KEY`, and `SUBMISSION_STORAGE_DIR` pointing at a
   persistent disk.
3. `npm run migrate` (safe to repeat; run it before every start of a new version).
4. `npm start --prefix backend`.

Limitations to check before choosing a host:

- **Persistent disk is required.** Submissions are files on local disk. On
  hosts whose disk is wiped on redeploy or restart, every submission is lost
  and pending evaluations fail.
- **The process must stay awake.** The evaluation worker runs inside the web
  process; hosts that suspend idle services will not evaluate after a deadline
  until the service is woken.
- **One instance only.** Sign-in throttling and file storage are local to the
  process.
- HTTPS is mandatory in production; the session cookie is `Secure`.
- Real student work must not be sent to the Gemini free tier without a privacy
  decision; use synthetic documents for demonstrations.

## Known limitations

- A live Gemini evaluation was not run during S08 verification (no API key
  was available); the adapter is covered by mocked tests only.
- NFR-02 (30 submissions in 30 minutes) is measured only with a simulated
  provider; real throughput depends on Gemini rate limits.
- No OCR; scanned PDFs are flagged for manual grading.
- Accounts have no name or roll-number field.
- No password reset.

See [docs/README.md](docs/README.md) for project documentation,
[docs/plan.md](docs/plan.md) for slice status,
[docs/S08_ENGINEERING_AUDIT.md](docs/S08_ENGINEERING_AUDIT.md) for the S08
audit findings and their resolution,
[docs/testing-evidence.md](docs/testing-evidence.md) for recorded test
results, and [docs/workflow-evidence.md](docs/workflow-evidence.md) for AI
iterations and human-review status.
