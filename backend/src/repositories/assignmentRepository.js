const database = require('../config/database');

function normalizeAssignment(row, criteria = []) {
  if (!row) {
    return null;
  }

  const rubric = criteria.map((criterion) => ({
    id: String(criterion.id),
    name: criterion.name,
    description: criterion.description,
    maxMark: Number(criterion.maxMark),
    position: Number(criterion.position),
  }));

  return {
    id: String(row.id),
    classroomId: String(row.classroomId),
    title: row.title,
    description: row.description,
    deadline: row.deadline instanceof Date ? row.deadline.toISOString() : row.deadline,
    rubricLockedAt: row.rubricLockedAt,
    totalMarks: rubric.reduce(
      (total, criterion) => total + Math.round(criterion.maxMark * 100),
      0,
    ) / 100,
    rubric,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

async function findCriteria(assignmentId) {
  const result = await database.query(
    `SELECT id, name, description,
            max_mark AS "maxMark", position
     FROM rubric_criteria
     WHERE assignment_id = $1
     ORDER BY position, id`,
    [assignmentId],
  );
  return result.rows;
}

async function findById(id) {
  const result = await database.query(
    `SELECT id, classroom_id AS "classroomId", title, description,
            deadline, rubric_locked_at AS "rubricLockedAt",
            created_at AS "createdAt", updated_at AS "updatedAt"
     FROM assignments
     WHERE id = $1`,
    [id],
  );
  if (!result.rows[0]) {
    return null;
  }

  return normalizeAssignment(result.rows[0], await findCriteria(id));
}

async function listForClassroom(classroomId) {
  const result = await database.query(
    `SELECT a.id, a.classroom_id AS "classroomId", a.title, a.description,
            a.deadline, a.rubric_locked_at AS "rubricLockedAt",
            a.created_at AS "createdAt", a.updated_at AS "updatedAt",
            COALESCE(SUM(rc.max_mark), 0) AS "totalMarks"
     FROM assignments a
     LEFT JOIN rubric_criteria rc ON rc.assignment_id = a.id
     WHERE a.classroom_id = $1
     GROUP BY a.id
     ORDER BY a.deadline ASC, a.id DESC`,
    [classroomId],
  );

  return result.rows.map((row) => ({
    id: String(row.id),
    classroomId: String(row.classroomId),
    title: row.title,
    description: row.description,
    deadline: row.deadline instanceof Date ? row.deadline.toISOString() : row.deadline,
    rubricLockedAt: row.rubricLockedAt,
    totalMarks: Number(row.totalMarks),
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  }));
}

async function create({ classroomId, title, description, deadline, rubric }) {
  const client = await database.connect();
  try {
    await client.query('BEGIN');
    const assignment = await client.query(
      `INSERT INTO assignments (classroom_id, title, description, deadline)
       VALUES ($1, $2, $3, $4)
       RETURNING id, classroom_id AS "classroomId", title, description,
                 deadline, rubric_locked_at AS "rubricLockedAt",
                 created_at AS "createdAt", updated_at AS "updatedAt"`,
      [classroomId, title, description, deadline],
    );
    const row = assignment.rows[0];

    const criteria = [];
    for (let index = 0; index < rubric.length; index += 1) {
      const criterion = rubric[index];
      const inserted = await client.query(
        `INSERT INTO rubric_criteria
           (assignment_id, name, description, max_mark, position)
         VALUES ($1, $2, $3, $4, $5)
         RETURNING id, name, description, max_mark AS "maxMark", position`,
        [row.id, criterion.name, criterion.description, criterion.maxMark, index + 1],
      );
      criteria.push(inserted.rows[0]);
    }

    await client.query('COMMIT');
    return normalizeAssignment(row, criteria);
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

async function update(id, classroomId, { title, description, deadline, rubric }) {
  const client = await database.connect();
  try {
    await client.query('BEGIN');
    const locked = await client.query(
      `SELECT id, classroom_id AS "classroomId", title, description,
              deadline, rubric_locked_at AS "rubricLockedAt",
              created_at AS "createdAt", updated_at AS "updatedAt"
       FROM assignments
       WHERE id = $1 AND classroom_id = $2
       FOR UPDATE`,
      [id, classroomId],
    );
    if (!locked.rows[0]) {
      await client.query('ROLLBACK');
      return null;
    }
    if (rubric !== undefined && locked.rows[0].rubricLockedAt) {
      await client.query('ROLLBACK');
      return { locked: true };
    }

    // ASG-01: once work depends on the deadline it may only be extended, and
    // only while submissions are still open. Released results freeze it.
    const currentDeadline = locked.rows[0].deadline instanceof Date
      ? locked.rows[0].deadline
      : new Date(locked.rows[0].deadline);
    const requestedDeadline = new Date(deadline);
    if (requestedDeadline.getTime() !== currentDeadline.getTime()) {
      const state = await client.query(
        `SELECT a.deadline <= NOW() AS "deadlinePassed",
                EXISTS (
                  SELECT 1 FROM submissions s WHERE s.assignment_id = a.id
                ) AS "hasSubmissions",
                EXISTS (
                  SELECT 1 FROM assignment_result_releases r
                  WHERE r.assignment_id = a.id
                ) AS "released"
         FROM assignments a
         WHERE a.id = $1`,
        [id],
      );
      const { deadlinePassed, hasSubmissions, released } = state.rows[0];
      let deadlineConflict = null;
      if (released) {
        deadlineConflict = 'DEADLINE_LOCKED_RESULTS_RELEASED';
      } else if (hasSubmissions && deadlinePassed) {
        deadlineConflict = 'DEADLINE_LOCKED_SUBMISSIONS_CLOSED';
      } else if (hasSubmissions && requestedDeadline.getTime() < currentDeadline.getTime()) {
        deadlineConflict = 'DEADLINE_CAN_ONLY_BE_EXTENDED';
      }
      if (deadlineConflict) {
        await client.query('ROLLBACK');
        return { deadlineConflict };
      }
    }

    const row = locked.rows[0];
    const updated = await client.query(
      `UPDATE assignments
       SET title = $3,
           description = $4,
           deadline = $5,
           updated_at = NOW()
       WHERE id = $1 AND classroom_id = $2
       RETURNING id, classroom_id AS "classroomId", title, description,
                 deadline, rubric_locked_at AS "rubricLockedAt",
                 created_at AS "createdAt", updated_at AS "updatedAt"`,
      [id, classroomId, title, description, deadline],
    );

    if (rubric !== undefined) {
      await client.query('DELETE FROM rubric_criteria WHERE assignment_id = $1', [id]);
      for (let index = 0; index < rubric.length; index += 1) {
        const criterion = rubric[index];
        await client.query(
          `INSERT INTO rubric_criteria
             (assignment_id, name, description, max_mark, position)
           VALUES ($1, $2, $3, $4, $5)`,
          [id, criterion.name, criterion.description, criterion.maxMark, index + 1],
        );
      }
    }

    const criteria = await client.query(
      `SELECT id, name, description, max_mark AS "maxMark", position
       FROM rubric_criteria
       WHERE assignment_id = $1
       ORDER BY position, id`,
      [id],
    );
    await client.query('COMMIT');
    return normalizeAssignment(updated.rows[0] || row, criteria.rows);
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

module.exports = {
  create,
  findById,
  listForClassroom,
  update,
};
