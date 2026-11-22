const HttpError = require('../middleware/httpError');

const MAX_DATABASE_ID = 9223372036854775807n;

function validateId(value, label) {
  const id = String(value);
  if (!/^[1-9]\d{0,18}$/.test(id) || BigInt(id) > MAX_DATABASE_ID) {
    throw new HttpError(400, 'INVALID_ID', `${label} must be a positive integer.`);
  }
  return id;
}

function createEvaluationService(repository, assignmentRepository, classroomRepository) {
  async function listAssignmentStatuses(user, rawClassroomId, rawAssignmentId) {
    if (!user || user.role !== 'Teacher') {
      throw new HttpError(403, 'FORBIDDEN', 'You are not allowed to access this resource.');
    }

    const classroomId = validateId(rawClassroomId, 'Classroom ID');
    const assignmentId = validateId(rawAssignmentId, 'Assignment ID');
    const classroom = await classroomRepository.findById(classroomId);
    if (!classroom || String(classroom.teacherId) !== String(user.id)) {
      throw new HttpError(404, 'CLASSROOM_NOT_FOUND', 'Classroom was not found.');
    }

    const assignment = await assignmentRepository.findById(assignmentId);
    if (!assignment || String(assignment.classroomId) !== classroomId) {
      throw new HttpError(404, 'ASSIGNMENT_NOT_FOUND', 'Assignment was not found.');
    }

    return repository.listAssignmentStatuses(classroomId, assignmentId);
  }

  return {
    listAssignmentStatuses,
  };
}

module.exports = {
  createEvaluationService,
  validateId,
};
