const fs = require('node:fs');
const path = require('node:path');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

const database = require('../src/config/database');

async function migrate() {
  const migrationPath = path.join(__dirname, '..', 'migrations', '001_create_s01_tables.sql');
  const migration = fs.readFileSync(migrationPath, 'utf8');

  await database.query(migration);
  console.log('S01 database migration completed.');
}

migrate()
  .catch((error) => {
    console.error('S01 database migration failed:', error.message);
    process.exitCode = 1;
  })
  .finally(() => database.end());
