// Runs the complete backend suite, including the PostgreSQL-backed tests.
// Without a database those tests would be skipped and the run would look
// green, so this script refuses to start instead. Use "npm run test:unit"
// for the tests that need no database.
const path = require('node:path');
const { spawnSync } = require('node:child_process');
require('dotenv').config({ path: path.join(__dirname, '..', '.env'), quiet: true });

if (process.env.TEST_DATABASE_URL) {
  process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
}

const missing = ['DATABASE_URL', 'SESSION_SECRET', 'FRONTEND_ORIGIN']
  .filter((name) => !process.env[name]);
if (missing.length) {
  console.error(
    `Cannot run the full backend test suite: ${missing.join(', ')} is not configured.\n`
    + 'Create backend/.env from backend/.env.example and point DATABASE_URL (or TEST_DATABASE_URL)\n'
    + 'at a PostgreSQL database. To run only the tests that need no database: npm run test:unit',
  );
  process.exit(1);
}

const result = spawnSync(
  process.execPath,
  ['--test', '--test-concurrency=1', ...process.argv.slice(2)],
  { cwd: path.join(__dirname, '..'), env: process.env, stdio: 'inherit' },
);
process.exit(result.status === null ? 1 : result.status);
