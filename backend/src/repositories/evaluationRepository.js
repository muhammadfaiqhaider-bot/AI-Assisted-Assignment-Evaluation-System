const { randomUUID } = require('node:crypto');
const database = require('../config/database');
const HttpError = require('../middleware/httpError');

function decimalToHundredths(value) {
  if (typeof value !== 'string' || !/^\d+(?:\.\d{1,2})?$/.test(value)) {
    throw new HttpError(400, 'INVALID_FINAL_MARK', 'Final marks must be decimal strings with at most two decimal places.');
  }
  const [whole, fraction = ''] = value.split('.');
  return (BigInt(whole) * 100n) + (fraction ? BigInt(fraction.padEnd(2, '0')) : 0n);
}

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
            CASE
              WHEN s.id IS NULL THEN 'no_submission'
              ELSE COALESCE(j.status, 'needs_attention')
            END AS status,
            COALESCE(fr.reviewed, FALSE) AS reviewed,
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
     FROM roster_students roster
     JOIN users u ON u.id = roster.student_id
     LEFT JOIN LATERAL (
       SELECT candidate.id, candidate.status, candidate.submitted_at
       FROM submissions candidate
       JOIN assignments a ON a.id = candidate.assignment_id
       WHERE candidate.assignment_id = $2
         AND candidate.student_id = roster.student_id
         AND candidate.status = 'accepted'
         AND candidate.submitted_at <= a.deadline
       ORDER BY candidate.submitted_at DESC, candidate.id DESC
       LIMIT 1
     ) s ON TRUE
     LEFT JOIN evaluation_jobs j ON j.submission_id = s.id
     LEFT JOIN final_results fr ON fr.submission_id = s.id
     ORDER BY u.email, u.id`,
    [classroomId, assignmentId],
  );
  return result.rows.map((row) => ({
    studentId: String(row.studentId),
    email: row.email,
    submissionId: row.submissionId === null ? null : String(row.submissionId),
    status: row.status,
    reviewed: row.reviewed,
    errorCode: row.errorCode,
    errorMessage: row.errorMessage,
    completedAt: row.completedAt instanceof Date
      ? row.completedAt.toISOString()
      : row.completedAt,
  }));
}

async function getReviewContext(classroomId, assignmentId, submissionId) {
  const submission = await database.query(
    `SELECT s.id, s.assignment_id AS "assignmentId",
            s.student_id AS "studentId", s.status,
            s.submitted_at AS "submittedAt",
            j.status AS "jobStatus",
            j.last_error_code AS "errorCode",
            j.last_error_message AS "errorMessage",
            e.id AS "evaluationId"
     FROM submissions s
     JOIN assignments a ON a.id = s.assignment_id
     LEFT JOIN evaluation_jobs j ON j.submission_id = s.id
     LEFT JOIN evaluations e ON e.submission_id = s.id
     WHERE s.id = $1
       AND s.assignment_id = $2
       AND s.status = 'accepted'
       AND s.submitted_at <= a.deadline
       AND NOT EXISTS (
         SELECT 1
         FROM submissions newer
         JOIN assignments newerAssignment ON newerAssignment.id = newer.assignment_id
         WHERE newer.assignment_id = s.assignment_id
           AND newer.student_id = s.student_id
           AND newer.status = 'accepted'
           AND newer.submitted_at <= newerAssignment.deadline
           AND (
             newer.submitted_at > s.submitted_at
             OR (newer.submitted_at = s.submitted_at AND newer.id > s.id)
           )
       )
     LIMIT 1`,
    [submissionId, assignmentId],
  );
  if (!submission.rows[0]) {
    const exists = await database.query(
      `SELECT id, status FROM submissions WHERE id = $1 AND assignment_id = $2`,
      [submissionId, assignmentId],
    );
    return exists.rows[0]
      ? { type: 'SUBMISSION_SUPERSEDED' }
      : null;
  }

  const row = submission.rows[0];
  const effectiveStatus = row.jobStatus || 'needs_attention';
  if (!['ready_for_review', 'needs_attention'].includes(effectiveStatus)) {
    return { type: 'REVIEW_NOT_AVAILABLE' };
  }
  if (effectiveStatus === 'ready_for_review' && !row.evaluationId) {
    return { type: 'REVIEW_NOT_AVAILABLE' };
  }

  const rubric = await database.query(
    `SELECT id, name, description, max_mark AS "maxMark", position
     FROM rubric_criteria
     WHERE assignment_id = $1
     ORDER BY position, id`,
    [assignmentId],
  );
  return {
    submissionId: String(row.id),
    studentId: String(row.studentId),
    status: effectiveStatus,
    evaluationId: row.evaluationId === null ? null : String(row.evaluationId),
    errorCode: row.errorCode,
    errorMessage: row.errorMessage,
    rubric: rubric.rows.map((criterion) => ({
      id: String(criterion.id),
      name: criterion.name,
      description: criterion.description,
      maxMark: String(criterion.maxMark),
      position: Number(criterion.position),
    })),
  };
}

async function getReview(classroomId, assignmentId, submissionId) {
  const context = await getReviewContext(classroomId, assignmentId, submissionId);
  if (!context || context.type) {
    return context;
  }

  const suggestions = [];
  if (context.status === 'ready_for_review' && context.evaluationId) {
    const result = await database.query(
      `SELECT rubric_criterion_id AS "rubricCriterionId",
              criterion_name AS "name",
              criterion_description AS "description",
              max_mark AS "maxMark",
              suggested_mark AS "suggestedMark",
              explanation,
              position
       FROM evaluation_criteria
       WHERE evaluation_id = $1
       ORDER BY position, id`,
      [context.evaluationId],
    );
    suggestions.push(...result.rows.map((criterion) => ({
      rubricCriterionId: String(criterion.rubricCriterionId),
      name: criterion.name,
      description: criterion.description,
      maxMark: String(criterion.maxMark),
      suggestedMark: String(criterion.suggestedMark),
      explanation: criterion.explanation,
      position: Number(criterion.position),
    })));
  }

  const saved = await database.query(
    `SELECT fr.reviewed,
            fr.total_final_marks AS "totalFinalMarks",
            frc.rubric_criterion_id AS "rubricCriterionId",
            frc.criterion_name AS "name",
            frc.criterion_description AS "description",
            frc.max_mark AS "maxMark",
            frc.final_mark AS "finalMark",
            frc.position
     FROM final_results fr
     LEFT JOIN final_result_criteria frc ON frc.submission_id = fr.submission_id
     WHERE fr.submission_id = $1
     ORDER BY frc.position, frc.id`,
    [submissionId],
  );
  const finalCriteria = saved.rows
    .filter((row) => row.rubricCriterionId !== null)
    .map((row) => ({
      rubricCriterionId: String(row.rubricCriterionId),
      name: row.name,
      description: row.description,
      maxMark: String(row.maxMark),
      finalMark: String(row.finalMark),
      position: Number(row.position),
    }));

  return {
    review: {
      submissionId: context.submissionId,
      evaluationId: context.evaluationId,
      studentId: context.studentId,
      status: context.status,
      reviewed: saved.rows[0]?.reviewed ?? false,
      suggestions,
      finalCriteria,
      totalFinalMarks: saved.rows[0]?.totalFinalMarks
        ? String(saved.rows[0].totalFinalMarks)
        : '0.00',
      errorCode: context.errorCode,
      errorMessage: context.errorMessage,
    },
  };
}

async function saveReview({ classroomId, assignmentId, submissionId, criteria }) {
  const client = await database.connect();
  try {
    await client.query('BEGIN');

    const assignment = await client.query(
      `SELECT id FROM assignments WHERE id = $1 AND classroom_id = $2 FOR UPDATE`,
      [assignmentId, classroomId],
    );
    if (!assignment.rows[0]) {
      await client.query('ROLLBACK');
      return null;
    }

    const submission = await client.query(
      `SELECT s.id, s.student_id AS "studentId", s.status, s.submitted_at AS "submittedAt",
              j.status AS "jobStatus", j.id AS "jobId", e.id AS "evaluationId"
       FROM submissions s
       JOIN assignments a ON a.id = s.assignment_id
       LEFT JOIN evaluation_jobs j ON j.submission_id = s.id
       LEFT JOIN evaluations e ON e.submission_id = s.id
       WHERE s.id = $1
         AND s.assignment_id = $2
         AND s.status = 'accepted'
         AND s.submitted_at <= a.deadline
       FOR UPDATE OF s`,
      [submissionId, assignmentId],
    );
    if (!submission.rows[0]) {
      await client.query('ROLLBACK');
      return { type: 'SUBMISSION_SUPERSEDED' };
    }
    const submissionRow = submission.rows[0];

    const latest = await client.query(
      `SELECT 1
       FROM submissions current
       JOIN assignments a ON a.id = current.assignment_id
       JOIN submissions newer ON newer.assignment_id = current.assignment_id
         AND newer.student_id = current.student_id
       WHERE current.id = $3
         AND current.assignment_id = $1
         AND current.student_id = $2
         AND current.status = 'accepted'
         AND newer.status = 'accepted'
         AND newer.submitted_at <= a.deadline
         AND (
           newer.submitted_at > current.submitted_at
           OR (newer.submitted_at = current.submitted_at AND newer.id > current.id)
         )
       LIMIT 1`,
      [assignmentId, submissionRow.studentId, submissionId],
    );
    if (latest.rows[0]) {
      await client.query('ROLLBACK');
      return { type: 'SUBMISSION_SUPERSEDED' };
    }
    if (submissionRow.jobId) {
      const lockedJob = await client.query(
        'SELECT id, status FROM evaluation_jobs WHERE id = $1 FOR UPDATE',
        [submissionRow.jobId],
      );
      submissionRow.jobStatus = lockedJob.rows[0] ? lockedJob.rows[0].status : null;
    }
    if (submissionRow.evaluationId) {
      await client.query(
        'SELECT id FROM evaluations WHERE id = $1 FOR UPDATE',
        [submissionRow.evaluationId],
      );
    }
    const effectiveStatus = submissionRow.jobStatus || 'needs_attention';
    if (!['ready_for_review', 'needs_attention'].includes(effectiveStatus)) {
      await client.query('ROLLBACK');
      return { type: 'REVIEW_NOT_AVAILABLE' };
    }
    if (effectiveStatus === 'ready_for_review' && !submissionRow.evaluationId) {
      await client.query('ROLLBACK');
      return { type: 'REVIEW_NOT_AVAILABLE' };
    }

    const rubric = await client.query(
      `SELECT id, name, description, max_mark AS "maxMark", position
       FROM rubric_criteria
       WHERE assignment_id = $1
       ORDER BY position, id
       FOR UPDATE`,
      [assignmentId],
    );

    if (criteria.length !== rubric.rows.length) {
      throw new HttpError(409, 'REVIEW_CRITERIA_CHANGED', 'The assignment rubric changed while the review was being saved.');
    }

    await client.query(
      `INSERT INTO final_results (
         submission_id, evaluation_id, assignment_id, student_id,
         total_final_marks, reviewed, reviewed_at, updated_at
       )
       VALUES ($1, $2, $3, $4, 0.00, FALSE, NULL, NOW())
       ON CONFLICT (submission_id) DO UPDATE
       SET evaluation_id = EXCLUDED.evaluation_id,
           assignment_id = EXCLUDED.assignment_id,
           student_id = EXCLUDED.student_id,
           total_final_marks = 0.00,
           reviewed = FALSE,
           reviewed_at = NULL,
           updated_at = NOW()
       RETURNING submission_id AS "submissionId"`,
      [
        submissionId,
        submissionRow.evaluationId,
        assignmentId,
        submissionRow.studentId,
      ],
    );

    await client.query(
      'DELETE FROM final_result_criteria WHERE submission_id = $1',
      [submissionId],
    );

    const rubricById = new Map(rubric.rows.map((criterion) => [
      String(criterion.id),
      criterion,
    ]));
    const submittedIds = new Set();
    const finalCriteria = [];
    for (const criterion of criteria) {
      const criterionId = String(criterion.rubricCriterionId);
      const rubricCriterion = rubricById.get(criterionId);
      if (!rubricCriterion) {
        throw new HttpError(409, 'REVIEW_CRITERIA_CHANGED', 'The assignment rubric changed while the review was being saved.');
      }
      if (submittedIds.has(criterionId)) {
        throw new HttpError(409, 'REVIEW_CRITERIA_CHANGED', 'The assignment rubric changed while the review was being saved.');
      }
      submittedIds.add(criterionId);
      if (
        decimalToHundredths(criterion.finalMark)
        > decimalToHundredths(String(rubricCriterion.maxMark))
      ) {
        throw new HttpError(409, 'REVIEW_CRITERIA_CHANGED', 'A criterion maximum changed while the review was being saved.');
      }
      const inserted = await client.query(
        `INSERT INTO final_result_criteria (
           submission_id, rubric_criterion_id, criterion_name,
           criterion_description, max_mark, final_mark, position
         )
         VALUES ($1, $2, $3, $4, $5, $6, $7)
         RETURNING rubric_criterion_id AS "rubricCriterionId",
                   criterion_name AS "name",
                   criterion_description AS "description",
                   max_mark AS "maxMark",
                   final_mark AS "finalMark",
                   position`,
        [
          submissionId,
          rubricCriterion.id,
          rubricCriterion.name,
          rubricCriterion.description,
          rubricCriterion.maxMark,
          criterion.finalMark,
          rubricCriterion.position,
        ],
      );
      finalCriteria.push({
        rubricCriterionId: String(inserted.rows[0].rubricCriterionId),
        name: inserted.rows[0].name,
        description: inserted.rows[0].description,
        maxMark: String(inserted.rows[0].maxMark),
        finalMark: String(inserted.rows[0].finalMark),
        position: Number(inserted.rows[0].position),
      });
    }

    if (submittedIds.size !== rubricById.size) {
      throw new HttpError(409, 'REVIEW_CRITERIA_CHANGED', 'The assignment rubric changed while the review was being saved.');
    }

    const total = await client.query(
      `SELECT COALESCE(SUM(final_mark), 0.00) AS "totalFinalMarks"
       FROM final_result_criteria
       WHERE submission_id = $1`,
      [submissionId],
    );
    await client.query(
      `UPDATE final_results
       SET total_final_marks = $2, updated_at = NOW()
       WHERE submission_id = $1`,
      [submissionId, total.rows[0].totalFinalMarks],
    );
    await client.query('COMMIT');
    return {
      status: effectiveStatus,
      finalCriteria,
      totalFinalMarks: String(total.rows[0].totalFinalMarks),
    };
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    throw error;
  } finally {
    client.release();
  }
}

async function completeReview(classroomId, assignmentId, submissionId) {
  const client = await database.connect();
  try {
    await client.query('BEGIN');

    const assignment = await client.query(
      `SELECT id FROM assignments WHERE id = $1 AND classroom_id = $2 FOR UPDATE`,
      [assignmentId, classroomId],
    );
    if (!assignment.rows[0]) {
      await client.query('ROLLBACK');
      return null;
    }

    const submission = await client.query(
      `SELECT s.id, s.student_id AS "studentId", s.status, s.submitted_at AS "submittedAt",
              j.status AS "jobStatus", j.id AS "jobId"
       FROM submissions s
       JOIN assignments a ON a.id = s.assignment_id
       LEFT JOIN evaluation_jobs j ON j.submission_id = s.id
       WHERE s.id = $1
         AND s.assignment_id = $2
         AND s.status = 'accepted'
         AND s.submitted_at <= a.deadline
       FOR UPDATE OF s`,
      [submissionId, assignmentId],
    );
    if (!submission.rows[0]) {
      await client.query('ROLLBACK');
      return { type: 'SUBMISSION_SUPERSEDED' };
    }
    const submissionRow = submission.rows[0];
    if (submissionRow.jobId) {
      const lockedJob = await client.query(
        'SELECT id, status FROM evaluation_jobs WHERE id = $1 FOR UPDATE',
        [submissionRow.jobId],
      );
      submissionRow.jobStatus = lockedJob.rows[0] ? lockedJob.rows[0].status : null;
    }
    const effectiveStatus = submissionRow.jobStatus || 'needs_attention';
    if (!['ready_for_review', 'needs_attention'].includes(effectiveStatus)) {
      await client.query('ROLLBACK');
      return { type: 'REVIEW_NOT_AVAILABLE' };
    }

    const latest = await client.query(
      `SELECT 1
       FROM submissions current
       JOIN assignments a ON a.id = current.assignment_id
       JOIN submissions newer ON newer.assignment_id = current.assignment_id
         AND newer.student_id = current.student_id
       WHERE current.id = $3
         AND current.assignment_id = $1
         AND current.student_id = $2
         AND current.status = 'accepted'
         AND newer.status = 'accepted'
         AND newer.submitted_at <= a.deadline
         AND (
           newer.submitted_at > current.submitted_at
           OR (newer.submitted_at = current.submitted_at AND newer.id > current.id)
         )
       LIMIT 1`,
      [assignmentId, submissionRow.studentId, submissionId],
    );
    if (latest.rows[0]) {
      await client.query('ROLLBACK');
      return { type: 'SUBMISSION_SUPERSEDED' };
    }

    const rubric = await client.query(
      `SELECT id FROM rubric_criteria
       WHERE assignment_id = $1
       ORDER BY position, id
       FOR UPDATE`,
      [assignmentId],
    );
    const finalResult = await client.query(
      `SELECT reviewed, total_final_marks AS "totalFinalMarks"
       FROM final_results
       WHERE submission_id = $1
       FOR UPDATE`,
      [submissionId],
    );
    if (!finalResult.rows[0]) {
      await client.query('ROLLBACK');
      return { type: 'REVIEW_INCOMPLETE' };
    }
    const saved = await client.query(
      `SELECT rubric_criterion_id AS "rubricCriterionId"
       FROM final_result_criteria
       WHERE submission_id = $1
       ORDER BY position, id
       FOR UPDATE`,
      [submissionId],
    );
    if (saved.rows.length !== rubric.rows.length) {
      await client.query('ROLLBACK');
      return { type: 'REVIEW_INCOMPLETE' };
    }
    const savedIds = saved.rows.map((row) => String(row.rubricCriterionId));
    const rubricIds = rubric.rows.map((criterion) => String(criterion.id));
    if (
      savedIds.length !== rubricIds.length
      || new Set(savedIds).size !== rubricIds.length
      || !rubricIds.every((id) => savedIds.includes(id))
    ) {
      await client.query('ROLLBACK');
      return { type: 'REVIEW_INCOMPLETE' };
    }

    const completed = await client.query(
      `UPDATE final_results
       SET reviewed = TRUE, reviewed_at = NOW(), updated_at = NOW()
       WHERE submission_id = $1
       RETURNING total_final_marks AS "totalFinalMarks"`,
      [submissionId],
    );
    await client.query('COMMIT');
    return {
      review: {
        submissionId,
        reviewed: true,
        status: effectiveStatus,
        totalFinalMarks: String(completed.rows[0].totalFinalMarks),
      },
    };
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    throw error;
  } finally {
    client.release();
  }
}

async function retryEvaluation(classroomId, assignmentId, submissionId) {
  const client = await database.connect();
  try {
    await client.query('BEGIN');
    const assignment = await client.query(
      'SELECT id FROM assignments WHERE id = $1 AND classroom_id = $2 FOR UPDATE',
      [assignmentId, classroomId],
    );
    if (!assignment.rows[0]) {
      await client.query('ROLLBACK');
      return null;
    }

    const released = await client.query(
      'SELECT 1 FROM assignment_result_releases WHERE assignment_id = $1',
      [assignmentId],
    );
    if (released.rows[0]) {
      await client.query('ROLLBACK');
      return { type: 'RESULTS_RELEASED' };
    }

    const submission = await client.query(
      `SELECT s.id, s.student_id AS "studentId"
       FROM submissions s
       JOIN assignments a ON a.id = s.assignment_id
       WHERE s.id = $1
         AND s.assignment_id = $2
         AND s.status = 'accepted'
         AND s.submitted_at <= a.deadline
       FOR UPDATE OF s`,
      [submissionId, assignmentId],
    );
    if (!submission.rows[0]) {
      const exists = await client.query(
        'SELECT 1 FROM submissions WHERE id = $1 AND assignment_id = $2',
        [submissionId, assignmentId],
      );
      await client.query('ROLLBACK');
      return exists.rows[0] ? { type: 'SUBMISSION_SUPERSEDED' } : null;
    }

    const finalResult = await client.query(
      'SELECT reviewed FROM final_results WHERE submission_id = $1 FOR UPDATE',
      [submissionId],
    );
    if (finalResult.rows[0] && finalResult.rows[0].reviewed) {
      await client.query('ROLLBACK');
      return { type: 'ALREADY_REVIEWED' };
    }

    const job = await client.query(
      `SELECT id, status, last_error_code AS "errorCode"
       FROM evaluation_jobs
       WHERE submission_id = $1
       FOR UPDATE`,
      [submissionId],
    );
    if (!job.rows[0]) {
      const inserted = await client.query(
        `INSERT INTO evaluation_jobs (submission_id, assignment_id, student_id)
         VALUES ($1, $2, $3)
         RETURNING id`,
        [submissionId, assignmentId, submission.rows[0].studentId],
      );
      await client.query('COMMIT');
      return { type: 'QUEUED', jobId: String(inserted.rows[0].id), previousErrorCode: 'JOB_NOT_SCHEDULED' };
    }
    if (job.rows[0].status !== 'needs_attention') {
      await client.query('ROLLBACK');
      return { type: 'RETRY_NOT_AVAILABLE' };
    }

    // The same job row is reused (one job per submission); retry_count and
    // last_retried_at keep the history of teacher-requested retries.
    await client.query(
      `UPDATE evaluation_jobs
       SET status = 'queued',
           attempt_count = 0,
           available_at = NOW(),
           last_error_code = NULL,
           last_error_message = NULL,
           completed_at = NULL,
           retry_count = retry_count + 1,
           last_retried_at = NOW(),
           updated_at = NOW()
       WHERE id = $1`,
      [job.rows[0].id],
    );
    await client.query('COMMIT');
    return {
      type: 'QUEUED',
      jobId: String(job.rows[0].id),
      previousErrorCode: job.rows[0].errorCode,
    };
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    throw error;
  } finally {
    client.release();
  }
}

module.exports = {
  retryEvaluation,
  claimNext,
  complete,
  completeReview,
  fail,
  getContext,
  getReview,
  getReviewContext,
  listAssignmentStatuses,
  saveReview,
};
