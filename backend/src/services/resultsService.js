const HttpError = require('../middleware/httpError');

const MAX_DATABASE_ID = 9223372036854775807n;

function validateId(value, label) {
  const id = String(value);
  if (!/^[1-9]\d{0,18}$/.test(id) || BigInt(id) > MAX_DATABASE_ID) {
    throw new HttpError(400, 'INVALID_ID', `${label} must be a positive integer.`);
  }
  return id;
}

// Spreadsheet applications execute cells that start with these characters.
function csvCell(value) {
  let text = value === null || value === undefined ? '' : String(value);
  if (/^[=+\-@\t\r]/.test(text)) {
    text = `'${text}`;
  }
  return `"${text.replace(/"/g, '""')}"`;
}

function createResultsService(repository, assignmentRepository, classroomRepository) {
  async function requireOwnedAssignment(user, rawClassroomId, rawAssignmentId) {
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
    return { classroomId, assignmentId };
  }

  async function getAssignmentStatus(user, rawClassroomId, rawAssignmentId) {
    const ids = await requireOwnedAssignment(user, rawClassroomId, rawAssignmentId);
    const status = await repository.getAssignmentReleaseStatus(ids.classroomId, ids.assignmentId);
    if (!status) {
      throw new HttpError(404, 'ASSIGNMENT_NOT_FOUND', 'Assignment was not found.');
    }
    return status;
  }

  async function releaseAssignment(user, rawClassroomId, rawAssignmentId) {
    const ids = await requireOwnedAssignment(user, rawClassroomId, rawAssignmentId);
    const result = await repository.releaseAssignmentResults(
      ids.classroomId,
      ids.assignmentId,
      String(user.id),
    );
    if (!result) {
      throw new HttpError(404, 'ASSIGNMENT_NOT_FOUND', 'Assignment was not found.');
    }
    if (result.type === 'DEADLINE_NOT_PASSED') {
      throw new HttpError(409, 'DEADLINE_NOT_PASSED', 'Results cannot be released before the assignment deadline.');
    }
    if (result.type === 'RUBRIC_NOT_LOCKED') {
      throw new HttpError(409, 'RUBRIC_NOT_LOCKED', 'The assignment rubric must be locked before results are released.');
    }
    if (result.type === 'NO_SUBMISSIONS') {
      throw new HttpError(409, 'NO_SUBMISSIONS', 'This assignment has no submissions and does not require result confirmation.');
    }
    if (result.type === 'REVIEWS_INCOMPLETE') {
      throw new HttpError(409, 'REVIEWS_INCOMPLETE', 'Every submitted student must have reviewed final marks before release.');
    }
    return result;
  }

  async function getStudentResult(user, rawClassroomId, rawAssignmentId) {
    if (!user || user.role !== 'Student') {
      throw new HttpError(403, 'FORBIDDEN', 'You are not allowed to access this resource.');
    }
    const classroomId = validateId(rawClassroomId, 'Classroom ID');
    const assignmentId = validateId(rawAssignmentId, 'Assignment ID');
    const classroom = await classroomRepository.findById(classroomId);
    if (!classroom || !(await classroomRepository.findMembership(classroomId, user.id))) {
      throw new HttpError(404, 'CLASSROOM_NOT_FOUND', 'Classroom was not found.');
    }
    const assignment = await assignmentRepository.findById(assignmentId);
    if (!assignment || String(assignment.classroomId) !== classroomId) {
      throw new HttpError(404, 'ASSIGNMENT_NOT_FOUND', 'Assignment was not found.');
    }
    const result = await repository.getStudentAssignmentResult(
      classroomId,
      assignmentId,
      String(user.id),
    );
    if (!result) {
      throw new HttpError(404, 'ASSIGNMENT_NOT_FOUND', 'Assignment was not found.');
    }
    return result;
  }

  // FR-21. Accounts store an email address and an account ID only, so the
  // student name column carries the email address.
  async function exportReleasedResults(user, rawClassroomId, rawAssignmentId) {
    const ids = await requireOwnedAssignment(user, rawClassroomId, rawAssignmentId);
    const data = await repository.getReleasedResultsForExport(ids.classroomId, ids.assignmentId);
    if (!data) {
      throw new HttpError(404, 'ASSIGNMENT_NOT_FOUND', 'Assignment was not found.');
    }
    if (!data.released) {
      throw new HttpError(409, 'RESULTS_NOT_RELEASED', 'Results can be exported only after they have been released.');
    }

    const lines = [[
      'Assignment title',
      'Student name',
      'Student ID',
      'Final marks',
      'Maximum marks',
      'Submission status',
    ]];
    for (const student of data.students) {
      lines.push([
        data.assignmentTitle,
        student.email,
        student.studentId,
        student.submitted ? (student.totalFinalMarks ?? '') : '0.00',
        data.totalMaxMarks,
        student.submitted ? 'Submitted' : 'Not submitted',
      ]);
    }
    return {
      filename: `assignment-${data.assignmentId}-results.csv`,
      csv: `\uFEFF${lines.map((line) => line.map(csvCell).join(',')).join('\r\n')}\r\n`,
    };
  }

  return {
    exportReleasedResults,
    getAssignmentStatus,
    getStudentResult,
    releaseAssignment,
  };
}

module.exports = { createResultsService, csvCell };
