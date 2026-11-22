const { randomUUID } = require('node:crypto');
const database = require('../config/database');

async function expireFinalAttempts(maxAttempts) {
  const result = await database.query(
    `UPDATE evaluation_jobs
     SET status = 'needs_attention',
         last_error_code = 'WORKER_INTERRUPTED',
         last_error_message = 'Worker stopped during the final attempt; manual review is required.',
         locked_until = NULL,
         lease_token = NULL,
         updated_at = NOW(),
         completed_at = NOW()
     WHERE status = 'processing'
       AND locked_until <= NOW()
       AND attempt_count >= $1`,
    [maxAttempts],
  );
  return result.rowCount;
}

async function claimNext({ leaseMs, maxAttempts }) {
  await expireFinalAttempts(maxAttempts);
  const leaseToken = randomUUID();
  const result = await database.query(
    `WITH candidate AS (
       SELECT j.id
       FROM evaluation_jobs j
       JOIN submissions s ON s.id = j.submission_id
       JOIN assignments a ON a.id = j.assignment_id
       WHERE (
           (j.status = 'queued' AND j.available_at <= NOW())
           OR (j.status = 'processing' AND j.locked_until <= NOW())
         )
         AND j.attempt_count < $1
         AND a.deadline <= NOW()
         AND a.rubric_locked_at IS NOT NULL
         AND s.status = 'accepted'
         AND s.submitted_at <= a.deadline
       ORDER BY j.available_at, j.id
       FOR UPDATE OF j SKIP LOCKED
       LIMIT 1
     )
     UPDATE evaluation_jobs j
     SET status = 'processing',
         attempt_count = j.attempt_count + 1,
         locked_until = NOW() + ($2::INTEGER * INTERVAL '1 millisecond'),
         lease_token = $3::UUID,
         last_error_code = NULL,
         last_error_message = NULL,
         updated_at = NOW()
     FROM candidate c
     WHERE j.id = c.id
     RETURNING j.id AS "jobId",
               j.submission_id AS "submissionId",
               j.assignment_id AS "assignmentId",
               j.student_id AS "studentId",
               j.attempt_count AS "attemptCount",
               j.lease_token AS "leaseToken"`,
    [maxAttempts, leaseMs, leaseToken],
  );

  return result.rows[0] || null;
}

async function getContext(job) {
  const result = await database.query(
    `SELECT s.id AS "submissionId",
            s.assignment_id AS "assignmentId",
            s.student_id AS "studentId",
            s.original_filename AS "originalFilename",
            s.mime_type AS "mimeType",
            s.file_size_bytes AS "fileSizeBytes",
            s.sha256,
            s.storage_key AS "storageKey",
            s.status AS "submissionStatus",
            a.title AS "assignmentTitle",
            a.deadline,
            a.rubric_locked_at AS "rubricLockedAt"
     FROM evaluation_jobs j
     JOIN submissions s ON s.id = j.submission_id
     JOIN assignments a ON a.id = j.assignment_id
     WHERE j.id = $1
       AND j.status = 'processing'
       AND j.lease_token = $2
       AND j.locked_until > NOW()
       AND a.deadline <= NOW()
       AND a.rubric_locked_at IS NOT NULL
       AND s.status = 'accepted'
       AND s.submitted_at <= a.deadline
       AND NOT EXISTS (
         SELECT 1
         FROM submissions newer
         WHERE newer.assignment_id = s.assignment_id
           AND newer.student_id = s.student_id
           AND newer.status = 'accepted'
           AND (
             newer.submitted_at > s.submitted_at
             OR (newer.submitted_at = s.submitted_at AND newer.id > s.id)
           )
       )
     LIMIT 1`,
    [job.jobId, job.leaseToken],
  );

  if (!result.rows[0]) {
    return null;
  }

  const criteria = await database.query(
    `SELECT id, name, description,
            max_mark AS "maxMark", position
     FROM rubric_criteria
     WHERE assignment_id = $1
     ORDER BY position, id`,
    [result.rows[0].assignmentId],
  );

  return {
    ...result.rows[0],
    fileSizeBytes: Number(result.rows[0].fileSizeBytes),
    deadline: result.rows[0].deadline instanceof Date
      ? result.rows[0].deadline.toISOString()
      : result.rows[0].deadline,
    criteria: criteria.rows.map((criterion) => ({
      id: String(criterion.id),
      name: criterion.name,
      description: criterion.description,
      maxMark: Number(criterion.maxMark),
      position: Number(criterion.position),
    })),
  };
}

async function complete(job, context, evaluation, { provider, model }) {
  const client = await database.connect();
  try {
    await client.query('BEGIN');
    await client.query(
      'SELECT id FROM assignments WHERE id = $1 FOR UPDATE',
      [context.assignmentId],
    );
    const submission = await client.query(
      `SELECT id, status, submitted_at AS "submittedAt"
       FROM submissions
       WHERE id = $1
       FOR UPDATE`,
      [context.submissionId],
    );
    const locked = await client.query(
      `SELECT status, lease_token AS "leaseToken"
       FROM evaluation_jobs
       WHERE id = $1
       FOR UPDATE`,
      [job.jobId],
    );
    const row = locked.rows[0];
    if (
      !row
      || row.status !== 'processing'
      || row.leaseToken !== job.leaseToken
      || !submission.rows[0]
    ) {
      await client.query('ROLLBACK');
      return false;
    }

    const current = await client.query(
      `SELECT s.id
       FROM submissions s
       JOIN assignments a ON a.id = s.assignment_id
       WHERE s.id = $1
         AND s.assignment_id = $2
         AND s.student_id = $3
         AND s.status = 'accepted'
         AND s.submitted_at <= a.deadline
         AND a.deadline <= NOW()
         AND a.rubric_locked_at IS NOT NULL
         AND NOT EXISTS (
           SELECT 1
           FROM submissions newer
           WHERE newer.assignment_id = s.assignment_id
             AND newer.student_id = s.student_id
             AND newer.status = 'accepted'
             AND (
               newer.submitted_at > s.submitted_at
               OR (newer.submitted_at = s.submitted_at AND newer.id > s.id)
             )
         )
       FOR UPDATE OF s, a`,
      [context.submissionId, context.assignmentId, context.studentId],
    );

    if (!current.rows[0]) {
      await client.query(
        `UPDATE evaluation_jobs
         SET status = 'superseded',
             lease_token = NULL,
             locked_until = NULL,
             updated_at = NOW()
         WHERE id = $1 AND status = 'processing' AND lease_token = $2`,
        [job.jobId, job.leaseToken],
      );
      await client.query('COMMIT');
      return false;
    }

    const currentRubric = await client.query(
      `SELECT id, name, description, max_mark AS "maxMark", position
       FROM rubric_criteria
       WHERE assignment_id = $1
       ORDER BY position, id`,
      [context.assignmentId],
    );
    const rubricMatches = currentRubric.rows.length === context.criteria.length
      && currentRubric.rows.every((criterion, index) => (
        String(criterion.id) === String(context.criteria[index].id)
        && Number(criterion.maxMark) === context.criteria[index].maxMark
        && criterion.name === context.criteria[index].name
        && criterion.description === context.criteria[index].description
      ));

    if (!rubricMatches) {
      await client.query(
        `UPDATE evaluation_jobs
         SET status = 'needs_attention',
             last_error_code = 'RUBRIC_CHANGED',
             last_error_message = 'The assignment rubric changed during evaluation; manual review is required.',
             lease_token = NULL,
             locked_until = NULL,
             updated_at = NOW(),
             completed_at = NOW()
         WHERE id = $1 AND status = 'processing' AND lease_token = $2`,
        [job.jobId, job.leaseToken],
      );
      await client.query('COMMIT');
      return false;
    }

    const inserted = await client.query(
      `INSERT INTO evaluations (
         job_id, submission_id, assignment_id,
         total_suggested_marks, provider, model
       )
       VALUES ($1, $2, $3, $4, $5, $6)
       ON CONFLICT (submission_id) DO NOTHING
       RETURNING id`,
      [
        job.jobId,
        context.submissionId,
        context.assignmentId,
        evaluation.totalSuggestedMarks,
        provider,
        model,
      ],
    );

    if (!inserted.rows[0]) {
      await client.query(
        `UPDATE evaluation_jobs
         SET status = 'ready_for_review',
             lease_token = NULL,
             locked_until = NULL,
             updated_at = NOW(),
             completed_at = NOW()
         WHERE id = $1 AND status = 'processing' AND lease_token = $2`,
        [job.jobId, job.leaseToken],
      );
      await client.query('COMMIT');
      return true;
    }

    const evaluationId = inserted.rows[0].id;
    const criteriaById = new Map(
      currentRubric.rows.map((criterion) => [String(criterion.id), criterion]),
    );

    for (const criterionResult of evaluation.criteria) {
      const criterion = criteriaById.get(String(criterionResult.criterionId));
      if (!criterion) {
        throw new Error('Validated evaluation references an unknown rubric criterion.');
      }

      await client.query(
        `INSERT INTO evaluation_criteria (
           evaluation_id, rubric_criterion_id, criterion_name,
           criterion_description, max_mark, suggested_mark,
           explanation, position
         )
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
        [
          evaluationId,
          criterion.id,
          criterion.name,
          criterion.description,
          criterion.maxMark,
          criterionResult.suggestedMark,
          criterionResult.explanation,
          criterion.position,
        ],
      );
    }

    await client.query(
      `UPDATE evaluation_jobs
       SET status = 'ready_for_review',
           lease_token = NULL,
           locked_until = NULL,
           last_error_code = NULL,
           last_error_message = NULL,
           updated_at = NOW(),
           completed_at = NOW()
       WHERE id = $1 AND status = 'processing' AND lease_token = $2`,
      [job.jobId, job.leaseToken],
    );
    await client.query('COMMIT');
    return true;
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    throw error;
  } finally {
    client.release();
  }
}

async function fail(job, { code, message, retryable, maxAttempts, retryDelayMs }) {
  const result = await database.query(
    `UPDATE evaluation_jobs
     SET status = CASE
           WHEN $4::BOOLEAN AND attempt_count < $5 THEN 'queued'
           ELSE 'needs_attention'
         END,
         available_at = CASE
           WHEN $4::BOOLEAN AND attempt_count < $5
             THEN NOW() + ($6::INTEGER * INTERVAL '1 millisecond')
           ELSE available_at
         END,
         last_error_code = CASE
           WHEN $4::BOOLEAN AND attempt_count < $5 THEN NULL
           ELSE $2
         END,
         last_error_message = CASE
           WHEN $4::BOOLEAN AND attempt_count < $5 THEN NULL
           ELSE $3
         END,
         lease_token = NULL,
         locked_until = NULL,
         updated_at = NOW(),
         completed_at = CASE
           WHEN $4::BOOLEAN AND attempt_count < $5 THEN NULL
           ELSE NOW()
         END
     WHERE id = $1
       AND status = 'processing'
       AND lease_token = $7::UUID
     RETURNING status`,
    [
      job.jobId,
      code,
      message,
      retryable,
      maxAttempts,
      retryDelayMs,
      job.leaseToken,
    ],
  );
  return result.rows[0] ? result.rows[0].status : null;
}

async function listAssignmentStatuses(classroomId, assignmentId) {
  const result = await database.query(
    `SELECT u.id AS "studentId",
            u.email,
            s.id AS "submissionId",
            CASE
              WHEN s.id IS NULL THEN 'no_submission'
              ELSE COALESCE(j.status, 'needs_attention')
            END AS status,
            CASE
              WHEN s.id IS NULL THEN NULL
              WHEN j.id IS NULL THEN 'JOB_NOT_SCHEDULED'
              ELSE j.last_error_code
            END AS "errorCode",
            CASE
              WHEN s.id IS NULL THEN NULL
              WHEN j.id IS NULL THEN 'Evaluation job is missing; manual review is required.'
              ELSE j.last_error_message
            END AS "errorMessage",
            j.completed_at AS "completedAt"
     FROM classroom_memberships cm
     JOIN users u ON u.id = cm.student_id
     LEFT JOIN LATERAL (
       SELECT candidate.id, candidate.status, candidate.submitted_at
       FROM submissions candidate
       JOIN assignments a ON a.id = candidate.assignment_id
       WHERE candidate.assignment_id = $2
         AND candidate.student_id = cm.student_id
         AND candidate.status = 'accepted'
         AND candidate.submitted_at <= a.deadline
       ORDER BY candidate.submitted_at DESC, candidate.id DESC
       LIMIT 1
     ) s ON TRUE
     LEFT JOIN evaluation_jobs j ON j.submission_id = s.id
     WHERE cm.classroom_id = $1
     ORDER BY u.email, u.id`,
    [classroomId, assignmentId],
  );
  return result.rows.map((row) => ({
    studentId: String(row.studentId),
    email: row.email,
    submissionId: row.submissionId === null ? null : String(row.submissionId),
    status: row.status,
    errorCode: row.errorCode,
    errorMessage: row.errorMessage,
    completedAt: row.completedAt instanceof Date
      ? row.completedAt.toISOString()
      : row.completedAt,
  }));
}

module.exports = {
  claimNext,
  complete,
  fail,
  getContext,
  listAssignmentStatuses,
};
