const fs = require('node:fs');
const fsp = require('node:fs/promises');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const database = require('../config/database');

function getStorageConfig() {
  if (!process.env.SUBMISSION_STORAGE_DIR) {
    throw new Error('SUBMISSION_STORAGE_DIR must be configured.');
  }

  const root = path.resolve(
    path.join(__dirname, '..', '..'),
    process.env.SUBMISSION_STORAGE_DIR,
  );

  const graceHours = Number(process.env.SUBMISSION_ORPHAN_GRACE_HOURS || '24');
  if (!Number.isInteger(graceHours) || graceHours <= 0) {
    throw new Error('SUBMISSION_ORPHAN_GRACE_HOURS must be a positive integer.');
  }

  return { root, graceHours };
}

function validateStorageRoot(root) {
  const backendRoot = path.resolve(path.join(__dirname, '..', '..'));
  const frontendRoot = path.resolve(backendRoot, '..', 'frontend');

  if (
    root === backendRoot
    || root === path.resolve(frontendRoot)
    || root.startsWith(path.resolve(frontendRoot, 'public') + path.sep)
    || root.startsWith(path.resolve(frontendRoot, 'dist') + path.sep)
  ) {
    throw new Error('SUBMISSION_STORAGE_DIR must be outside public frontend directories.');
  }
}

async function initializeSubmissionStorage() {
  const { root, graceHours } = getStorageConfig();
  validateStorageRoot(root);

  await fsp.mkdir(root, { recursive: true, mode: 0o700 });
  const stat = await fsp.stat(root);
  if (!stat.isDirectory()) {
    throw new Error('SUBMISSION_STORAGE_DIR does not resolve to a directory.');
  }
  await fsp.access(root, fs.constants.R_OK | fs.constants.W_OK);

  return { root, graceHours };
}

function createStorageKey(extension) {
  const allowed = new Set(['pdf', 'doc', 'docx']);
  if (!allowed.has(extension)) {
    throw new Error('Unsupported submission storage extension.');
  }
  return `${randomUUID()}.${extension}`;
}

function resolveStoragePath(root, storageKey) {
  if (
    typeof storageKey !== 'string'
    || !/^[A-Za-z0-9][A-Za-z0-9_-]*\.(pdf|doc|docx)$/.test(storageKey)
  ) {
    throw new Error('Invalid submission storage key.');
  }

  const resolvedRoot = path.resolve(root);
  const resolvedPath = path.resolve(resolvedRoot, storageKey);
  if (path.dirname(resolvedPath) !== resolvedRoot) {
    throw new Error('Submission storage path escaped the private directory.');
  }
  return resolvedPath;
}

async function writeSubmission(root, storageKey, buffer) {
  const target = resolveStoragePath(root, storageKey);
  await fsp.writeFile(target, buffer, { flag: 'wx', mode: 0o600 });
  return target;
}

async function removeSubmission(root, storageKey) {
  const target = resolveStoragePath(root, storageKey);
  await fsp.unlink(target).catch((error) => {
    if (error.code !== 'ENOENT') {
      throw error;
    }
  });
}

async function reconcileOrphans({ root, graceHours }) {
  const result = await database.query(
    'SELECT storage_key AS "storageKey" FROM submissions',
  );
  const referenced = new Set(result.rows.map((row) => row.storageKey));
  const cutoff = Date.now() - graceHours * 60 * 60 * 1000;
  const entries = await fsp.readdir(root, { withFileTypes: true });

  for (const entry of entries) {
    if (!entry.isFile() || referenced.has(entry.name)) {
      continue;
    }

    const entryPath = path.join(root, entry.name);
    try {
      const stat = await fsp.stat(entryPath);
      if (stat.mtimeMs < cutoff) {
        await fsp.unlink(entryPath);
        console.log(`Removed orphaned submission file: ${entry.name}`);
      }
    } catch (error) {
      console.error(`Orphan reconciliation skipped ${entry.name}: ${error.message}`);
    }
  }
}

module.exports = {
  createStorageKey,
  initializeSubmissionStorage,
  reconcileOrphans,
  removeSubmission,
  resolveStoragePath,
  writeSubmission,
};
