const fs = require('node:fs');
const path = require('node:path');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

const database = require('../src/config/database');

async function migrate() {
  const migrationPaths = [
    '001_create_s01_tables.sql',
    '002_create_s02_classrooms.sql',
    '003_create_s03_assignments.sql',
    '004_create_s04_submissions.sql',
    '005_create_s05_evaluations.sql',
    '006_create_s06_final_results.sql',
    '007_create_s07_result_releases.sql',
    '008_create_s08_templates_and_retries.sql',
  ];

  for (const migrationName of migrationPaths) {
    const migrationPath = path.join(__dirname, '..', 'migrations', migrationName);
    const migration = fs.readFileSync(migrationPath, 'utf8');
    await database.query(migration);
    console.log(`Applied ${migrationName}.`);
  }

  console.log('Database migrations completed.');
}

migrate()
  .catch((error) => {
    console.error('Database migration failed:', error.message);
    process.exitCode = 1;
  })
  .finally(() => database.end());
