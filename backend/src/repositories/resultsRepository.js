const database = require('../config/database');

async function queryAssignmentReleaseStatus(queryable, classroomId, assignmentId) {
  const result = await queryable.query(
    `WITH assignment AS (
       SELECT id, deadline, deadline <= NOW() AS "deadlinePassed",
              rubric_locked_at
       FROM assignments
       WHERE classroom_id = $1 AND id = $2
     ),
     latest_submissions AS (
       SELECT DISTINCT ON (s.student_id) s.id, s.student_id
       FROM submissions s
       JOIN assignment a ON a.id = s.assignment_id
       WHERE s.status = 'accepted'
         AND s.submitted_at <= a.deadline
       ORDER BY s.student_id, s.submitted_at DESC, s.id DESC
     ),
     rubric_count AS (
       SELECT COUNT(*)::INTEGER AS count
       FROM rubric_criteria
       WHERE assignment_id = $2
     ),
     review_counts AS (
       SELECT COUNT(*)::INTEGER AS submitted_count,
              COUNT(*) FILTER (
                WHERE fr.reviewed = TRUE
                  AND (
                    SELECT COUNT(*)::INTEGER
                    FROM final_result_criteria frc
                    WHERE frc.submission_id = latest.id
                  ) = rubric_count.count
              )::INTEGER AS reviewed_count
       FROM latest_submissions latest
       CROSS JOIN rubric_count
       LEFT JOIN final_results fr ON fr.submission_id = latest.id
     )
     SELECT a."deadlinePassed",
            a.rubric_locked_at AS "rubricLockedAt",
            review_counts.submitted_count AS "submittedCount",
            review_counts.reviewed_count AS "reviewedCount",
            release.released_at AS "releasedAt"
     FROM assignment a
     CROSS JOIN review_counts
     LEFT JOIN assignment_result_releases release
       ON release.assignment_id = a.id`,
    [classroomId, assignmentId],
  );
  const row = result.rows[0];
  if (!row) {
    return null;
  }
  const submittedCount = Number(row.submittedCount);
  const reviewedCount = Number(row.reviewedCount);
  return {
    released: row.releasedAt !== null,
    releasedAt: row.releasedAt instanceof Date
      ? row.releasedAt.toISOString()
      : row.releasedAt,
    noSubmissions: submittedCount === 0,
    submittedCount,
    reviewedCount,
    allSubmittedReviewed: submittedCount > 0 && reviewedCount === submittedCount,
    deadlinePassed: row.deadlinePassed,
    rubricLocked: row.rubricLockedAt !== null,
  };
}

async function getAssignmentReleaseStatus(classroomId, assignmentId) {
  return queryAssignmentReleaseStatus(database, classroomId, assignmentId);
}

async function releaseAssignmentResults(classroomId, assignmentId, teacherId) {
  const client = await database.connect();
  try {
    await client.query('BEGIN');
    const assignment = await client.query(
      `SELECT id, deadline <= NOW() AS "deadlinePassed",
              rubric_locked_at AS "rubricLockedAt"
       FROM assignments
       WHERE classroom_id = $1 AND id = $2
       FOR UPDATE`,
      [classroomId, assignmentId],
    );
    if (!assignment.rows[0]) {
      await client.query('ROLLBACK');
      return null;
    }

    const existing = await client.query(
      `SELECT released_at AS "releasedAt"
       FROM assignment_result_releases
       WHERE assignment_id = $1`,
      [assignmentId],
    );
    if (existing.rows[0]) {
      const status = await queryAssignmentReleaseStatus(client, classroomId, assignmentId);
      await client.query('COMMIT');
      return { ...status, alreadyReleased: true };
    }

    const status = await queryAssignmentReleaseStatus(client, classroomId, assignmentId);
    if (status.noSubmissions) {
      await client.query('ROLLBACK');
      return { type: 'NO_SUBMISSIONS' };
    }
    if (!assignment.rows[0].deadlinePassed) {
      await client.query('ROLLBACK');
      return { type: 'DEADLINE_NOT_PASSED' };
    }
    if (!assignment.rows[0].rubricLockedAt) {
      await client.query('ROLLBACK');
      return { type: 'RUBRIC_NOT_LOCKED' };
    }

    if (!status.allSubmittedReviewed) {
      await client.query('ROLLBACK');
      return {
        type: 'REVIEWS_INCOMPLETE',
        submittedCount: status.submittedCount,
        reviewedCount: status.reviewedCount,
      };
    }

    await client.query(
      `INSERT INTO assignment_result_releases (assignment_id, released_by)
       VALUES ($1, $2)`,
      [assignmentId, teacherId],
    );
    const released = await queryAssignmentReleaseStatus(client, classroomId, assignmentId);
    await client.query('COMMIT');
    return { ...released, alreadyReleased: false };
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

async function getStudentAssignmentResult(classroomId, assignmentId, studentId) {
  const assignmentResult = await database.query(
    `SELECT a.id AS "assignmentId",
            a.title AS "assignmentTitle",
            release.released_at AS "releasedAt",
            a.deadline <= NOW() AS "deadlinePassed",
            NOT EXISTS (
              SELECT 1
              FROM submissions s
              WHERE s.assignment_id = a.id
                AND s.status = 'accepted'
                AND s.submitted_at <= a.deadline
            ) AS "noSubmissions",
            COALESCE((
              SELECT SUM(rc.max_mark)
              FROM rubric_criteria rc
              WHERE rc.assignment_id = a.id
            ), 0)::NUMERIC(10, 2) AS "totalMaxMarks"
     FROM assignments a
     LEFT JOIN assignment_result_releases release
       ON release.assignment_id = a.id
     WHERE a.classroom_id = $1 AND a.id = $2`,
    [classroomId, assignmentId],
  );
  const assignment = assignmentResult.rows[0];
  if (!assignment) {
    return null;
  }
  if (!assignment.releasedAt) {
    // RES-01 / FR-10 / FR-11: when the deadline has passed and nobody
    // submitted, no teacher confirmation is required and every enrolled
    // student receives zero automatically.
    if (assignment.deadlinePassed && assignment.noSubmissions) {
      return {
        released: true,
        releasedAt: null,
        noSubmissions: true,
        result: {
          assignmentId: String(assignment.assignmentId),
          assignmentTitle: assignment.assignmentTitle,
          submissionStatus: 'no_submission',
          totalFinalMarks: '0.00',
          totalMaxMarks: String(assignment.totalMaxMarks),
          criteria: [],
        },
      };
    }
    return { released: false };
  }

  const submissionResult = await database.query(
    `SELECT s.id
     FROM submissions s
     JOIN assignments a ON a.id = s.assignment_id
     WHERE s.assignment_id = $1
       AND s.student_id = $2
       AND s.status = 'accepted'
       AND s.submitted_at <= a.deadline
     ORDER BY s.submitted_at DESC, s.id DESC
     LIMIT 1`,
    [assignmentId, studentId],
  );
  const submission = submissionResult.rows[0];
  if (!submission) {
    return {
      released: true,
      releasedAt: assignment.releasedAt instanceof Date
        ? assignment.releasedAt.toISOString()
        : assignment.releasedAt,
      result: {
        assignmentId: String(assignment.assignmentId),
        assignmentTitle: assignment.assignmentTitle,
        submissionStatus: 'no_submission',
        totalFinalMarks: '0.00',
        totalMaxMarks: String(assignment.totalMaxMarks),
        criteria: [],
      },
    };
  }

  const finalResult = await database.query(
    `SELECT fr.total_final_marks AS "totalFinalMarks",
            frc.rubric_criterion_id AS "rubricCriterionId",
            frc.criterion_name AS name,
            frc.max_mark AS "maxMark",
            frc.final_mark AS "finalMark",
            frc.position
     FROM final_results fr
     LEFT JOIN final_result_criteria frc ON frc.submission_id = fr.submission_id
     WHERE fr.assignment_id = $1
       AND fr.student_id = $2
       AND fr.submission_id = $3
     ORDER BY frc.position, frc.id`,
    [assignmentId, studentId, submission.id],
  );
  if (!finalResult.rows[0]) {
    // Defensive: deadline guards prevent this state, but legacy data must
    // not crash the student view.
    console.error(
      `Released assignment ${assignmentId} has no final result for submission ${submission.id}.`,
    );
    return {
      released: true,
      releasedAt: assignment.releasedAt instanceof Date
        ? assignment.releasedAt.toISOString()
        : assignment.releasedAt,
      resultPending: true,
      result: null,
    };
  }

  const criteria = finalResult.rows
    .filter((row) => row.rubricCriterionId !== null)
    .map((row) => ({
      rubricCriterionId: String(row.rubricCriterionId),
      name: row.name,
      maxMark: String(row.maxMark),
      finalMark: String(row.finalMark),
      position: Number(row.position),
    }));

  return {
    released: true,
    releasedAt: assignment.releasedAt instanceof Date
      ? assignment.releasedAt.toISOString()
      : assignment.releasedAt,
    result: {
      assignmentId: String(assignment.assignmentId),
      assignmentTitle: assignment.assignmentTitle,
      submissionStatus: 'submitted',
      totalFinalMarks: String(finalResult.rows[0].totalFinalMarks),
      totalMaxMarks: String(assignment.totalMaxMarks),
      criteria,
    },
  };
}

async function getReleasedResultsForExport(classroomId, assignmentId) {
  const assignmentResult = await database.query(
    `SELECT a.id, a.title,
            release.released_at AS "releasedAt",
            COALESCE((
              SELECT SUM(rc.max_mark)
              FROM rubric_criteria rc
              WHERE rc.assignment_id = a.id
            ), 0)::NUMERIC(10, 2) AS "totalMaxMarks"
     FROM assignments a
     LEFT JOIN assignment_result_releases release
       ON release.assignment_id = a.id
     WHERE a.classroom_id = $1 AND a.id = $2`,
    [classroomId, assignmentId],
  );
  const assignment = assignmentResult.rows[0];
  if (!assignment) {
    return null;
  }
  if (!assignment.releasedAt) {
    return { released: false };
  }

  const rows = await database.query(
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
            fr.total_final_marks AS "totalFinalMarks"
     FROM roster_students roster
     JOIN users u ON u.id = roster.student_id
     LEFT JOIN LATERAL (
       SELECT candidate.id
       FROM submissions candidate
       JOIN assignments a ON a.id = candidate.assignment_id
       WHERE candidate.assignment_id = $2
         AND candidate.student_id = roster.student_id
         AND candidate.status = 'accepted'
         AND candidate.submitted_at <= a.deadline
       ORDER BY candidate.submitted_at DESC, candidate.id DESC
       LIMIT 1
     ) s ON TRUE
     LEFT JOIN final_results fr ON fr.submission_id = s.id
     ORDER BY u.email, u.id`,
    [classroomId, assignmentId],
  );

  return {
    released: true,
    assignmentId: String(assignment.id),
    assignmentTitle: assignment.title,
    totalMaxMarks: String(assignment.totalMaxMarks),
    students: rows.rows.map((row) => ({
      studentId: String(row.studentId),
      email: row.email,
      submitted: row.submissionId !== null,
      totalFinalMarks: row.totalFinalMarks === null ? null : String(row.totalFinalMarks),
    })),
  };
}

module.exports = {
  getReleasedResultsForExport,
  getAssignmentReleaseStatus,
  getStudentAssignmentResult,
  releaseAssignmentResults,
};
