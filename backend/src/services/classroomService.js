const { randomInt } = require('node:crypto');
const HttpError = require('../middleware/httpError');

const JOIN_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const JOIN_CODE_LENGTH = 10;
const MAX_CODE_ATTEMPTS = 5;
const JOIN_CODE_PATTERN = /^[A-HJ-NP-Z2-9]{10}$/;
const MAX_DATABASE_ID = 9223372036854775807n;

function generateJoinCode() {
  return Array.from({ length: JOIN_CODE_LENGTH }, () => (
    JOIN_CODE_ALPHABET[randomInt(JOIN_CODE_ALPHABET.length)]
  )).join('');
}

function validateId(value, label) {
  const id = String(value);

  if (!/^[1-9]\d{0,18}$/.test(id) || BigInt(id) > MAX_DATABASE_ID) {
    throw new HttpError(400, 'INVALID_ID', `${label} must be a positive integer.`);
  }

  return id;
}

function validateName(value) {
  if (typeof value !== 'string') {
    throw new HttpError(400, 'INVALID_CLASSROOM_NAME', 'Classroom name is required.');
  }

  const name = value.trim();
  if (!name || name.length > 100) {
    throw new HttpError(400, 'INVALID_CLASSROOM_NAME', 'Classroom name must contain 1 to 100 characters.');
  }

  return name;
}

function isDuplicateJoinCode(error) {
  return error.code === '23505' && error.constraint === 'classrooms_join_code_key';
}

function isDuplicateMembership(error) {
  return error.code === '23505' && error.constraint === 'classroom_memberships_pkey';
}

function createClassroomService(repository, options = {}) {
  const createCode = options.generateJoinCode || generateJoinCode;

  async function requireOwnedClassroom(classroomId, teacherId) {
    const classroom = await repository.findById(classroomId);

    if (!classroom || String(classroom.teacherId) !== String(teacherId)) {
      throw new HttpError(404, 'CLASSROOM_NOT_FOUND', 'Classroom was not found.');
    }

    return classroom;
  }

  async function createClassroom(teacherId, input) {
    const name = validateName(input && input.name);

    for (let attempt = 0; attempt < MAX_CODE_ATTEMPTS; attempt += 1) {
      try {
        return await repository.create({ teacherId, name, joinCode: createCode() });
      } catch (error) {
        if (!isDuplicateJoinCode(error) || attempt === MAX_CODE_ATTEMPTS - 1) {
          throw error;
        }
      }
    }

    throw new Error('Classroom code generation failed.');
  }

  async function listClassrooms(user) {
    return user.role === 'Teacher'
      ? repository.listForTeacher(user.id)
      : repository.listForStudent(user.id);
  }

  async function getClassroom(user, rawClassroomId) {
    const classroomId = validateId(rawClassroomId, 'Classroom ID');
    const classroom = await repository.findById(classroomId);

    if (!classroom) {
      throw new HttpError(404, 'CLASSROOM_NOT_FOUND', 'Classroom was not found.');
    }

    if (user.role === 'Teacher') {
      if (String(classroom.teacherId) !== String(user.id)) {
        throw new HttpError(404, 'CLASSROOM_NOT_FOUND', 'Classroom was not found.');
      }

      const members = await repository.listMembers(classroomId);
      return { ...classroom, members };
    }

    const membership = await repository.findMembership(classroomId, user.id);
    if (!membership) {
      throw new HttpError(404, 'CLASSROOM_NOT_FOUND', 'Classroom was not found.');
    }

    const { joinCode, teacherId, ...studentClassroom } = classroom;
    return studentClassroom;
  }

  async function joinClassroom(studentId, input) {
    const joinCode = typeof (input && input.joinCode) === 'string'
      ? input.joinCode.trim().toUpperCase()
      : '';

    if (!JOIN_CODE_PATTERN.test(joinCode)) {
      throw new HttpError(404, 'INVALID_CLASSROOM_CODE', 'A classroom with that code was not found.');
    }

    const classroom = await repository.findByJoinCode(joinCode);
    if (!classroom) {
      throw new HttpError(404, 'INVALID_CLASSROOM_CODE', 'A classroom with that code was not found.');
    }

    try {
      await repository.addMembership(classroom.id, studentId);
    } catch (error) {
      if (isDuplicateMembership(error)) {
        throw new HttpError(409, 'ALREADY_CLASSROOM_MEMBER', 'You have already joined this classroom.');
      }

      throw error;
    }

    return {
      id: classroom.id,
      name: classroom.name,
      createdAt: classroom.createdAt,
    };
  }

  async function renameClassroom(teacherId, rawClassroomId, input) {
    const classroomId = validateId(rawClassroomId, 'Classroom ID');
    const name = validateName(input && input.name);
    await requireOwnedClassroom(classroomId, teacherId);

    return {
      ...await repository.updateName(classroomId, teacherId, name),
      memberCount: (await repository.findById(classroomId)).memberCount,
    };
  }

  async function regenerateJoinCode(teacherId, rawClassroomId) {
    const classroomId = validateId(rawClassroomId, 'Classroom ID');
    const classroom = await requireOwnedClassroom(classroomId, teacherId);

    for (let attempt = 0; attempt < MAX_CODE_ATTEMPTS; attempt += 1) {
      const joinCode = createCode();
      if (joinCode === classroom.joinCode) {
        continue;
      }

      try {
        return await repository.updateJoinCode(classroomId, teacherId, joinCode);
      } catch (error) {
        if (!isDuplicateJoinCode(error) || attempt === MAX_CODE_ATTEMPTS - 1) {
          throw error;
        }
      }
    }

    throw new Error('Classroom code generation failed.');
  }

  async function removeStudent(teacherId, rawClassroomId, rawStudentId) {
    const classroomId = validateId(rawClassroomId, 'Classroom ID');
    const studentId = validateId(rawStudentId, 'Student ID');
    await requireOwnedClassroom(classroomId, teacherId);

    if (!(await repository.removeMembership(classroomId, studentId))) {
      throw new HttpError(404, 'CLASSROOM_MEMBER_NOT_FOUND', 'Classroom member was not found.');
    }
  }

  async function leaveClassroom(studentId, rawClassroomId) {
    const classroomId = validateId(rawClassroomId, 'Classroom ID');
    const membership = await repository.findMembership(classroomId, studentId);

    if (!membership) {
      throw new HttpError(404, 'CLASSROOM_MEMBERSHIP_NOT_FOUND', 'Classroom membership was not found.');
    }

    await repository.removeMembership(classroomId, studentId);
  }

  return {
    createClassroom,
    getClassroom,
    joinClassroom,
    leaveClassroom,
    listClassrooms,
    regenerateJoinCode,
    removeStudent,
    renameClassroom,
  };
}

module.exports = {
  createClassroomService,
  generateJoinCode,
  validateName,
};
