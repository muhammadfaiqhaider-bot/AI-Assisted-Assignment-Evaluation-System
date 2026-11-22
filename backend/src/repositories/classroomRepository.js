const database = require('../config/database');

async function create({ teacherId, name, joinCode }) {
  const result = await database.query(
    `INSERT INTO classrooms (teacher_id, name, join_code)
     VALUES ($1, $2, $3)
     RETURNING id, name, join_code AS "joinCode", created_at AS "createdAt"`,
    [teacherId, name, joinCode],
  );

  return { ...result.rows[0], memberCount: 0 };
}

async function listForTeacher(teacherId) {
  const result = await database.query(
    `SELECT c.id, c.name, c.join_code AS "joinCode",
            c.created_at AS "createdAt",
            COUNT(cm.student_id)::int AS "memberCount"
     FROM classrooms c
     LEFT JOIN classroom_memberships cm ON cm.classroom_id = c.id
     WHERE c.teacher_id = $1
     GROUP BY c.id
     ORDER BY c.created_at DESC, c.id DESC`,
    [teacherId],
  );

  return result.rows;
}

async function listForStudent(studentId) {
  const result = await database.query(
    `SELECT c.id, c.name, c.created_at AS "createdAt",
            u.email AS "teacherEmail"
     FROM classroom_memberships cm
     JOIN classrooms c ON c.id = cm.classroom_id
     JOIN users u ON u.id = c.teacher_id
     WHERE cm.student_id = $1
     ORDER BY cm.joined_at DESC, c.id DESC`,
    [studentId],
  );

  return result.rows;
}

async function findById(id) {
  const result = await database.query(
    `SELECT c.id, c.teacher_id AS "teacherId", c.name,
            c.join_code AS "joinCode",
            c.created_at AS "createdAt",
            COUNT(cm.student_id)::int AS "memberCount"
     FROM classrooms c
     LEFT JOIN classroom_memberships cm ON cm.classroom_id = c.id
     WHERE c.id = $1
     GROUP BY c.id`,
    [id],
  );

  return result.rows[0] || null;
}

async function listMembers(classroomId) {
  const result = await database.query(
    `SELECT u.id, u.email, cm.joined_at AS "joinedAt"
     FROM classroom_memberships cm
     JOIN users u ON u.id = cm.student_id
     WHERE cm.classroom_id = $1
     ORDER BY cm.joined_at, u.id`,
    [classroomId],
  );

  return result.rows;
}

async function findByJoinCode(joinCode) {
  const result = await database.query(
    `SELECT id, teacher_id AS "teacherId", name,
            created_at AS "createdAt"
     FROM classrooms
     WHERE join_code = $1`,
    [joinCode],
  );

  return result.rows[0] || null;
}

async function findMembership(classroomId, studentId) {
  const result = await database.query(
    `SELECT classroom_id AS "classroomId",
            student_id AS "studentId",
            joined_at AS "joinedAt"
     FROM classroom_memberships
     WHERE classroom_id = $1 AND student_id = $2`,
    [classroomId, studentId],
  );

  return result.rows[0] || null;
}

async function addMembership(classroomId, studentId) {
  const result = await database.query(
    `INSERT INTO classroom_memberships (classroom_id, student_id)
     VALUES ($1, $2)
     RETURNING classroom_id AS "classroomId",
               student_id AS "studentId",
               joined_at AS "joinedAt"`,
    [classroomId, studentId],
  );

  return result.rows[0];
}

async function updateName(id, teacherId, name) {
  const result = await database.query(
    `UPDATE classrooms
     SET name = $3
     WHERE id = $1 AND teacher_id = $2
     RETURNING id, name, join_code AS "joinCode",
               created_at AS "createdAt"`,
    [id, teacherId, name],
  );

  return result.rows[0] || null;
}

async function updateJoinCode(id, teacherId, joinCode) {
  const result = await database.query(
    `UPDATE classrooms
     SET join_code = $3
     WHERE id = $1 AND teacher_id = $2
     RETURNING id, name, join_code AS "joinCode",
               created_at AS "createdAt"`,
    [id, teacherId, joinCode],
  );

  return result.rows[0] || null;
}

async function removeMembership(classroomId, studentId) {
  const client = await database.connect();
  try {
    await client.query('BEGIN');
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
      return false;
    }

    await client.query(
      `DELETE FROM classroom_memberships
       WHERE classroom_id = $1 AND student_id = $2`,
      [classroomId, studentId],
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

module.exports = {
  addMembership,
  create,
  findById,
  findByJoinCode,
  findMembership,
  listForStudent,
  listForTeacher,
  listMembers,
  removeMembership,
  updateJoinCode,
  updateName,
};
