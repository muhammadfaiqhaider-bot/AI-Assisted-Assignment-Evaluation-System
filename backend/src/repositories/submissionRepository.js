const database = require('../config/database');

function normalizeSubmission(row) {
  if (!row) {
    return null;
  }

  return {
    id: String(row.id),
    assignmentId: String(row.assignmentId),
    studentId: String(row.studentId),
    originalFilename: row.originalFilename,
    mimeType: row.mimeType,
    fileSizeBytes: Number(row.fileSizeBytes),
    sha256: row.sha256,
    storageKey: row.storageKey,
    status: row.status,
    submittedAt: row.submittedAt instanceof Date
      ? row.submittedAt.toISOString()
      : row.submittedAt,
    createdAt: row.createdAt,
  };
}

function toPublicSubmission(row) {
  if (!row) {
    return null;
  }

  return {
    id: String(row.id),
    assignmentId: String(row.assignmentId),
    status: row.status,
    originalFilename: row.originalFilename,
    mimeType: row.mimeType,
    fileSizeBytes: Number(row.fileSizeBytes),
    submittedAt: row.submittedAt instanceof Date
      ? row.submittedAt.toISOString()
      : row.submittedAt,
  };
}

async function findAccepted(assignmentId, studentId) {
  const result = await database.query(
    `SELECT s.id, s.assignment_id AS "assignmentId",
            s.student_id AS "studentId",
            s.original_filename AS "originalFilename",
            s.mime_type AS "mimeType",
            s.file_size_bytes AS "fileSizeBytes",
            s.sha256, s.storage_key AS "storageKey",
            s.status, s.submitted_at AS "submittedAt",
            s.created_at AS "createdAt"
     FROM submissions s
     JOIN assignments a ON a.id = s.assignment_id
     WHERE s.assignment_id = $1
       AND s.student_id = $2
       AND s.status = 'accepted'
       AND s.submitted_at <= a.deadline
     LIMIT 1`,
    [assignmentId, studentId],
  );
  return normalizeSubmission(result.rows[0]);
}

async function findEligibleById(submissionId) {
  const result = await database.query(
    `SELECT s.id, s.assignment_id AS "assignmentId",
            s.student_id AS "studentId",
            s.original_filename AS "originalFilename",
            s.mime_type AS "mimeType",
            s.file_size_bytes AS "fileSizeBytes",
            s.sha256, s.storage_key AS "storageKey",
            s.status, s.submitted_at AS "submittedAt",
            s.created_at AS "createdAt"
     FROM submissions s
     JOIN assignments a ON a.id = s.assignment_id
     WHERE s.id = $1
       AND s.status = 'accepted'
       AND s.submitted_at <= a.deadline
     LIMIT 1`,
    [submissionId],
  );
  return normalizeSubmission(result.rows[0]);
}

async function findById(submissionId) {
  const result = await database.query(
    `SELECT s.id, s.assignment_id AS "assignmentId",
            s.student_id AS "studentId",
            s.original_filename AS "originalFilename",
            s.mime_type AS "mimeType",
            s.file_size_bytes AS "fileSizeBytes",
            s.sha256, s.storage_key AS "storageKey",
            s.status, s.submitted_at AS "submittedAt",
            s.created_at AS "createdAt"
     FROM submissions s
     WHERE s.id = $1`,
    [submissionId],
  );
  return normalizeSubmission(result.rows[0]);
}

async function listVersions(assignmentId, studentId) {
  const result = await database.query(
    `SELECT s.id, s.assignment_id AS "assignmentId",
            s.student_id AS "studentId",
            s.original_filename AS "originalFilename",
            s.mime_type AS "mimeType",
            s.file_size_bytes AS "fileSizeBytes",
            s.sha256, s.storage_key AS "storageKey",
            s.status, s.submitted_at AS "submittedAt",
            s.created_at AS "createdAt"
     FROM submissions s
     WHERE s.assignment_id = $1 AND s.student_id = $2
     ORDER BY s.submitted_at DESC, s.id DESC`,
    [assignmentId, studentId],
  );
  return result.rows.map(normalizeSubmission);
}

async function listTeacherRoster(classroomId, assignmentId) {
  const result = await database.query(
    `WITH roster_students AS (
       SELECT cm.student_id
       FROM classroom_memberships cm
       WHERE cm.classroom_id = $1
       UNION
       SELECT s.student_id
       FROM submissions s
       JOIN assignments a ON a.id = s.assignment_id
       WHERE s.assignment_id = $2
         AND s.status = 'accepted'
         AND s.submitted_at <= a.deadline
     )
     SELECT u.id AS "studentId",
            u.email,
            s.id AS "submissionId",
            s.original_filename AS "originalFilename",
            s.mime_type AS "mimeType",
            s.file_size_bytes AS "fileSizeBytes",
            s.submitted_at AS "submittedAt",
            s.status
     FROM roster_students roster
     JOIN users u ON u.id = roster.student_id
     LEFT JOIN submissions s
       ON s.assignment_id = $2
      AND s.student_id = roster.student_id
      AND s.status = 'accepted'
      AND s.submitted_at <= (
        SELECT a.deadline FROM assignments a WHERE a.id = $2
      )
     ORDER BY u.email, u.id`,
    [classroomId, assignmentId],
  );
  return result.rows.map((row) => ({
    studentId: String(row.studentId),
    email: row.email,
    submitted: Boolean(row.submissionId),
    submission: row.submissionId ? {
      id: String(row.submissionId),
      status: row.status,
      originalFilename: row.originalFilename,
      mimeType: row.mimeType,
      fileSizeBytes: Number(row.fileSizeBytes),
      submittedAt: row.submittedAt instanceof Date
        ? row.submittedAt.toISOString()
        : row.submittedAt,
    } : null,
  }));
}

async function createAcceptedWithTransaction({
  classroomId,
  assignmentId,
  studentId,
  originalFilename,
  mimeType,
  fileSizeBytes,
  sha256,
  storageKey,
  writeFile,
  removeFile,
}) {
  const client = await database.connect();
  let written = false;

  try {
    await client.query('BEGIN');

    const assignment = await client.query(
      `SELECT id, classroom_id AS "classroomId", title, deadline,
              deadline <= NOW() AS "deadlinePassed",
              rubric_locked_at AS "rubricLockedAt"
       FROM assignments
       WHERE id = $1 AND classroom_id = $2
       FOR UPDATE`,
      [assignmentId, classroomId],
    );
    if (!assignment.rows[0]) {
      await client.query('ROLLBACK');
      return { type: 'ASSIGNMENT_NOT_FOUND' };
    }

    const membership = await client.query(
      `SELECT classroom_id AS "classroomId",
              student_id AS "studentId",
              joined_at AS "joinedAt"
       FROM classroom_memberships
       WHERE classroom_id = $1 AND student_id = $2
       FOR UPDATE`,
      [classroomId, studentId],
    );
    if (!membership.rows[0]) {
      await client.query('ROLLBACK');
      return { type: 'MEMBERSHIP_NOT_FOUND' };
    }

    // The database clock also stamps submitted_at, so it decides lateness.
    if (assignment.rows[0].deadlinePassed) {
      await client.query('ROLLBACK');
      return { type: 'DEADLINE_PASSED' };
    }

    await writeFile();
    written = true;

    await client.query(
      `UPDATE submissions
       SET status = 'superseded'
       WHERE assignment_id = $1
         AND student_id = $2
         AND status = 'accepted'`,
      [assignmentId, studentId],
    );

    const inserted = await client.query(
      `INSERT INTO submissions (
         assignment_id, student_id, original_filename,
         mime_type, file_size_bytes, sha256,
         storage_key, status, submitted_at, created_at
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7, 'accepted', NOW(), NOW())
       RETURNING id, assignment_id AS "assignmentId",
                 student_id AS "studentId",
                 original_filename AS "originalFilename",
                 mime_type AS "mimeType",
                 file_size_bytes AS "fileSizeBytes",
                 sha256, storage_key AS "storageKey",
                 status, submitted_at AS "submittedAt",
                 created_at AS "createdAt"`,
      [
        assignmentId,
        studentId,
        originalFilename,
        mimeType,
        fileSizeBytes,
        sha256,
        storageKey,
      ],
    );

    await client.query(
      `UPDATE evaluation_jobs
       SET status = 'superseded',
           lease_token = NULL,
           locked_until = NULL,
           updated_at = NOW()
       WHERE submission_id IN (
         SELECT id
         FROM submissions
         WHERE assignment_id = $1
           AND student_id = $2
           AND status = 'superseded'
       )
         AND status IN (
           'queued',
           'processing',
           'ready_for_review',
           'needs_attention'
         )`,
      [assignmentId, studentId],
    );

    await client.query(
      `INSERT INTO evaluation_jobs (submission_id, assignment_id, student_id)
       VALUES ($1, $2, $3)`,
      [inserted.rows[0].id, assignmentId, studentId],
    );

    await client.query(
      `UPDATE assignments
       SET rubric_locked_at = COALESCE(rubric_locked_at, NOW()),
           updated_at = NOW()
       WHERE id = $1 AND classroom_id = $2`,
      [assignmentId, classroomId],
    );

    await client.query('COMMIT');
    return { type: 'CREATED', submission: normalizeSubmission(inserted.rows[0]) };
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    if (written) {
      try {
        const committed = await database.query(
          'SELECT 1 FROM submissions WHERE storage_key = $1 LIMIT 1',
          [storageKey],
        );
        if (!committed.rows[0]) {
          await removeFile().catch((cleanupError) => {
            console.error('Submission file cleanup failed:', cleanupError.message);
          });
        }
      } catch (reconciliationError) {
        console.error(
          'Submission commit reconciliation failed; retained file:',
          reconciliationError.message,
        );
      }
    }
    throw error;
  } finally {
    client.release();
  }
}

module.exports = {
  createAcceptedWithTransaction,
  findAccepted,
  findEligibleById,
  findById,
  listVersions,
  listTeacherRoster,
  toPublicSubmission,
};
