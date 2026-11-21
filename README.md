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

3. Create the development database in PostgreSQL, then apply the schema:

   ```powershell
   npm run migrate
   ```

4. Start the backend and frontend in separate VS Code terminals:

   ```powershell
   npm run dev:backend
   npm run dev:frontend
   ```

   Open the Vite URL shown in the frontend terminal (normally
   `http://localhost:5173`). The Vite development server proxies `/api`
   requests to `http://localhost:3000`; set `BACKEND_URL` if the backend
   listens elsewhere.

The VS Code **Tasks: Run Task** menu provides matching dependency,
migration and development-server tasks. The server tasks can be run
together with **Start application**.

## Verification

- Run the focused S02 suite with `node --test backend/test/classrooms.test.js`.
- Run the complete backend suite with `npm run test:backend` after the
  local PostgreSQL environment is configured.
- Build the frontend with `npm run build:frontend`.

See [docs/README.md](docs/README.md) for project documentation and
[docs/plan.md](docs/plan.md) for slice status.
