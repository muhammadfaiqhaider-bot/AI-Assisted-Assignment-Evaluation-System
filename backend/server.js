const path = require('node:path');
require('dotenv').config({ path: path.join(__dirname, '.env') });

const app = require('./src/app');
const database = require('./src/config/database');
const {
  initializeSubmissionStorage,
  reconcileOrphans,
} = require('./src/services/submissionStorageService');
const evaluationRepository = require('./src/repositories/evaluationRepository');
const { createAiAdapter } = require('./src/services/ai/aiAdapter');
const { createGeminiAdapter } = require('./src/services/ai/geminiAdapter');
const { createEvaluationWorker } = require('./src/workers/evaluationWorker');
const { verifyExtractionDependencies } = require('./src/services/documentExtractionService');

const port = Number(process.env.PORT) || 3000;
let server;
const evaluationWorker = createEvaluationWorker({
  repository: evaluationRepository,
  aiAdapter: createAiAdapter(createGeminiAdapter()),
  initializeStorage: initializeSubmissionStorage,
});

async function start() {
  verifyExtractionDependencies();
  const storage = await initializeSubmissionStorage();
  await reconcileOrphans(storage);
  server = app.listen(port, () => {
    console.log(`Backend listening on port ${port}.`);
  });
  evaluationWorker.start();
}

start().catch(async (error) => {
  console.error(`Startup failed: ${error.message}`);
  await evaluationWorker.stop();
  await database.end().catch((databaseError) => {
    console.error(`Database shutdown failed: ${databaseError.message}`);
  });
  process.exitCode = 1;
});

let shuttingDown = false;
async function shutdown() {
  if (shuttingDown) {
    return;
  }
  shuttingDown = true;
  await evaluationWorker.stop();

  if (server) {
    await new Promise((resolve) => server.close(resolve));
  }
  await database.end().catch((error) => {
    console.error('Database shutdown failed:', error.message);
    process.exitCode = 1;
  });
}

process.on('unhandledRejection', (reason) => {
  console.error('Unhandled promise rejection:', reason instanceof Error ? reason.stack : reason);
});
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
