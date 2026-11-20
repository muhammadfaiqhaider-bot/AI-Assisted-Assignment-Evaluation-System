const path = require('node:path');
require('dotenv').config({ path: path.join(__dirname, '.env') });

const app = require('./src/app');
const database = require('./src/config/database');

const port = Number(process.env.PORT) || 3000;
const server = app.listen(port, () => {
  console.log(`Backend listening on port ${port}.`);
});

function shutdown() {
  server.close(() => {
    database.end().catch((error) => {
      console.error('Database shutdown failed:', error.message);
      process.exitCode = 1;
    });
  });
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
