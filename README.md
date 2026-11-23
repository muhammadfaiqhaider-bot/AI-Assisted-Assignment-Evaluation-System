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
The migration command applies S07 migration 007 as well.

The VS Code **Tasks: Run Task** menu provides matching dependency,
migration and development-server tasks. The server tasks can be run
together with **Start application**.

## Verification

- Run the focused S05 suite with
  `npm --prefix backend run test:evaluations:postgres`.
- Run S06/S07 review and results integration tests from `backend` with
  `node --env-file=.env --test --test-concurrency=1 test/s06Review.test.js test/s06ReviewApi.test.js`.
- Run the S04 submission regression suite with
  `npm --prefix backend run test:submissions:postgres`.
- Run the complete backend suite with `npm run test:backend` after the
  local PostgreSQL environment is configured.
- Build the frontend with `npm run build:frontend`.

See [docs/README.md](docs/README.md) for project documentation and
[docs/plan.md](docs/plan.md) for slice status,
[docs/testing-evidence.md](docs/testing-evidence.md) for recorded test
results, and [docs/workflow-evidence.md](docs/workflow-evidence.md) for AI
iterations and human-review status.
