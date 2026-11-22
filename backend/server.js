const path = require('node:path');
require('dotenv').config({ path: path.join(__dirname, '.env') });

const app = require('./src/app');
const database = require('./src/config/database');
const {
  initializeSubmissionStorage,
  reconcileOrphans,
} = require('./src/services/submissionStorageService');

const port = Number(process.env.PORT) || 3000;
let server;

async function start() {
  const storage = await initializeSubmissionStorage();
  await reconcileOrphans(storage);
  server = app.listen(port, () => {
    console.log(`Backend listening on port ${port}.`);
  });
}

start().catch(async (error) => {
  console.error(`Startup failed: ${error.message}`);
  await database.end().catch((databaseError) => {
    console.error(`Database shutdown failed: ${databaseError.message}`);
  });
  process.exitCode = 1;
});

function shutdown() {
  if (!server) {
    database.end().catch(() => {});
    return;
  }
  server.close(() => {
    database.end().catch((error) => {
      console.error('Database shutdown failed:', error.message);
      process.exitCode = 1;
    });
  });
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
