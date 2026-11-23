const HttpError = require('../middleware/httpError');

const MAX_DATABASE_ID = 9223372036854775807n;
const MAX_MARK = 999999.99;

function validateId(value, label) {
  const id = String(value);
  if (!/^[1-9]\d{0,18}$/.test(id) || BigInt(id) > MAX_DATABASE_ID) {
    throw new HttpError(400, 'INVALID_ID', `${label} must be a positive integer.`);
  }
  return id;
}

function validateTitle(value) {
  if (typeof value !== 'string') {
    throw new HttpError(400, 'INVALID_ASSIGNMENT_TITLE', 'Assignment title is required.');
  }
  const title = value.trim();
  if (!title || title.length > 200) {
    throw new HttpError(400, 'INVALID_ASSIGNMENT_TITLE', 'Assignment title must contain 1 to 200 characters.');
  }
  return title;
}

function validateDescription(value) {
  if (value === undefined || value === null || value === '') {
    return null;
  }
  if (typeof value !== 'string' || value.length > 5000) {
    throw new HttpError(400, 'INVALID_ASSIGNMENT_DESCRIPTION', 'Assignment description must not exceed 5000 characters.');
  }
  return value;
}

function validateDeadline(value) {
  if (typeof value !== 'string' || !value.trim()) {
    throw new HttpError(400, 'INVALID_ASSIGNMENT_DEADLINE', 'Assignment deadline must be a valid timestamp.');
  }
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    throw new HttpError(400, 'INVALID_ASSIGNMENT_DEADLINE', 'Assignment deadline must be a valid timestamp.');
  }
  return parsed.toISOString();
}

function validateRubric(value) {
  if (!Array.isArray(value) || value.length === 0) {
    throw new HttpError(400, 'INVALID_RUBRIC', 'The rubric must contain at least one criterion.');
  }

  return value.map((criterion) => {
    if (!criterion || typeof criterion !== 'object') {
      throw new HttpError(400, 'INVALID_RUBRIC_CRITERION', 'Each rubric criterion is invalid.');
    }
    if (typeof criterion.name !== 'string') {
      throw new HttpError(400, 'INVALID_RUBRIC_CRITERION', 'Rubric criterion name is required.');
    }
    const name = criterion.name.trim();
    if (!name || name.length > 100) {
      throw new HttpError(400, 'INVALID_RUBRIC_CRITERION', 'Rubric criterion name must contain 1 to 100 characters.');
    }

    const description = criterion.description === undefined || criterion.description === null
      ? null
      : criterion.description;
    if (description !== null && (typeof description !== 'string' || description.length > 2000)) {
      throw new HttpError(400, 'INVALID_RUBRIC_CRITERION', 'Rubric criterion description must not exceed 2000 characters.');
    }

    if (
      typeof criterion.maxMark !== 'number'
      || !Number.isFinite(criterion.maxMark)
      || criterion.maxMark < 0
      || criterion.maxMark > MAX_MARK
    ) {
      throw new HttpError(400, 'INVALID_MAX_MARK', 'Maximum mark must be a non-negative number no greater than 999999.99.');
    }
    if (Math.abs(criterion.maxMark * 100 - Math.round(criterion.maxMark * 100)) > 1e-7) {
      throw new HttpError(400, 'INVALID_MAX_MARK', 'Maximum mark can have at most two decimal places.');
    }

    return { name, description, maxMark: criterion.maxMark };
  });
}

function createAssignmentService(repository, classroomRepository) {
  async function requireOwnedClassroom(classroomId, teacherId) {
    const classroom = await classroomRepository.findById(classroomId);
    if (!classroom || String(classroom.teacherId) !== String(teacherId)) {
      throw new HttpError(404, 'CLASSROOM_NOT_FOUND', 'Classroom was not found.');
    }
    return classroom;
  }

  async function requireVisibleClassroom(rawClassroomId, user) {
    const classroomId = validateId(rawClassroomId, 'Classroom ID');
    const classroom = await classroomRepository.findById(classroomId);
    if (!classroom) {
      throw new HttpError(404, 'CLASSROOM_NOT_FOUND', 'Classroom was not found.');
    }
    if (user.role === 'Teacher') {
      if (String(classroom.teacherId) !== String(user.id)) {
        throw new HttpError(404, 'CLASSROOM_NOT_FOUND', 'Classroom was not found.');
      }
    } else if (!(await classroomRepository.findMembership(classroomId, user.id))) {
      throw new HttpError(404, 'CLASSROOM_NOT_FOUND', 'Classroom was not found.');
    }
    return classroomId;
  }

  async function createAssignment(teacherId, rawClassroomId, input) {
    const classroomId = validateId(rawClassroomId, 'Classroom ID');
    await requireOwnedClassroom(classroomId, teacherId);

    const title = validateTitle(input && input.title);
    const description = validateDescription(input && input.description);
    const deadline = validateDeadline(input && input.deadline);
    if (new Date(deadline).getTime() <= Date.now()) {
      throw new HttpError(400, 'INVALID_ASSIGNMENT_DEADLINE', 'Assignment deadline must be in the future.');
    }
    const rubric = validateRubric(input && input.rubric);

    return repository.create({ classroomId, title, description, deadline, rubric });
  }

  async function listAssignments(user, rawClassroomId) {
    const classroomId = await requireVisibleClassroom(rawClassroomId, user);
    return repository.listForClassroom(classroomId);
  }

  async function getAssignment(user, rawClassroomId, rawAssignmentId) {
    const classroomId = await requireVisibleClassroom(rawClassroomId, user);
    const assignmentId = validateId(rawAssignmentId, 'Assignment ID');
    const assignment = await repository.findById(assignmentId);
    if (!assignment || assignment.classroomId !== classroomId) {
      throw new HttpError(404, 'ASSIGNMENT_NOT_FOUND', 'Assignment was not found.');
    }
    return assignment;
  }

  async function updateAssignment(teacherId, rawClassroomId, rawAssignmentId, input) {
    const classroomId = validateId(rawClassroomId, 'Classroom ID');
    const assignmentId = validateId(rawAssignmentId, 'Assignment ID');
    await requireOwnedClassroom(classroomId, teacherId);

    if (!input || typeof input !== 'object') {
      throw new HttpError(400, 'INVALID_REQUEST', 'A request body is required.');
    }
    const allowed = ['title', 'description', 'deadline', 'rubric'];
    if (!allowed.some((field) => Object.prototype.hasOwnProperty.call(input, field))) {
      throw new HttpError(400, 'INVALID_REQUEST', 'No editable assignment fields were provided.');
    }

    const existing = await repository.findById(assignmentId);
    if (!existing || existing.classroomId !== classroomId) {
      throw new HttpError(404, 'ASSIGNMENT_NOT_FOUND', 'Assignment was not found.');
    }

    const title = Object.prototype.hasOwnProperty.call(input, 'title')
      ? validateTitle(input.title)
      : existing.title;
    const description = Object.prototype.hasOwnProperty.call(input, 'description')
      ? validateDescription(input.description)
      : existing.description;
    const deadline = Object.prototype.hasOwnProperty.call(input, 'deadline')
      ? validateDeadline(input.deadline)
      : existing.deadline;
    const rubric = Object.prototype.hasOwnProperty.call(input, 'rubric')
      ? validateRubric(input.rubric)
      : undefined;

    const updated = await repository.update(assignmentId, classroomId, {
      title,
      description,
      deadline,
      rubric,
    });
    if (!updated) {
      throw new HttpError(404, 'ASSIGNMENT_NOT_FOUND', 'Assignment was not found.');
    }
    if (updated.locked) {
      throw new HttpError(409, 'RUBRIC_LOCKED', 'The rubric is locked because submissions have begun.');
    }
    if (updated.deadlineConflict) {
      const messages = {
        DEADLINE_LOCKED_RESULTS_RELEASED:
          'The deadline cannot be changed after results have been released.',
        DEADLINE_LOCKED_SUBMISSIONS_CLOSED:
          'The deadline cannot be changed after it has passed for an assignment with submissions.',
        DEADLINE_CAN_ONLY_BE_EXTENDED:
          'Submissions have begun, so the deadline can only be moved later.',
      };
      throw new HttpError(409, updated.deadlineConflict, messages[updated.deadlineConflict]);
    }
    return updated;
  }

  return {
    createAssignment,
    getAssignment,
    listAssignments,
    updateAssignment,
  };
}

module.exports = {
  createAssignmentService,
  validateDeadline,
  validateRubric,
  validateTitle,
};
