const HttpError = require('../middleware/httpError');

const MAX_DATABASE_ID = 9223372036854775807n;

function validateId(value, label) {
  const id = String(value);
  if (!/^[1-9]\d{0,18}$/.test(id) || BigInt(id) > MAX_DATABASE_ID) {
    throw new HttpError(400, 'INVALID_ID', `${label} must be a positive integer.`);
  }
  return id;
}

function markToHundredths(value) {
  if (typeof value !== 'string' || !/^\d+(?:\.\d{1,2})?$/.test(value)) {
    throw new HttpError(400, 'INVALID_FINAL_MARK', 'Final marks must be decimal strings with at most two decimal places.');
  }

  const [whole, fraction = ''] = value.split('.');
  const fractionValue = fraction ? BigInt(fraction.padEnd(2, '0')) : 0n;
  const hundredths = (BigInt(whole) * 100n) + fractionValue;
  return hundredths;
}

function formatHundredths(value) {
  const hundredths = typeof value === 'bigint' ? value : BigInt(value);
  const whole = hundredths / 100n;
  const fraction = (hundredths % 100n).toString().padStart(2, '0');
  return `${whole}.${fraction}`;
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

    const students = await repository.listAssignmentStatuses(classroomId, assignmentId);
    const submitted = students.filter((student) => student.submissionId !== null);
    return {
      students: students.map((student) => ({
        ...student,
        reviewed: Boolean(student.reviewed),
      })),
      allSubmittedReviewed: submitted.length > 0 && submitted.every((student) => (
        student.reviewed
        && ['ready_for_review', 'needs_attention'].includes(student.status)
      )),
    };
  }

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

  async function getReview(user, rawClassroomId, rawAssignmentId, rawSubmissionId) {
    const ids = await requireOwnedAssignment(user, rawClassroomId, rawAssignmentId);
    const submissionId = validateId(rawSubmissionId, 'Submission ID');
    const result = await repository.getReview(ids.classroomId, ids.assignmentId, submissionId);
    if (!result) {
      throw new HttpError(404, 'SUBMISSION_NOT_FOUND', 'Submission was not found.');
    }
    if (result.type === 'SUBMISSION_SUPERSEDED') {
      throw new HttpError(409, 'SUBMISSION_SUPERSEDED', 'This submission is stale or superseded.');
    }
    if (result.type === 'REVIEW_NOT_AVAILABLE') {
      throw new HttpError(409, 'REVIEW_NOT_AVAILABLE', 'This evaluation cannot be reviewed yet.');
    }
    return result.review;
  }

  async function saveReview(user, rawClassroomId, rawAssignmentId, rawSubmissionId, input) {
    const ids = await requireOwnedAssignment(user, rawClassroomId, rawAssignmentId);
    const submissionId = validateId(rawSubmissionId, 'Submission ID');
    if (!input || !Array.isArray(input.criteria) || input.criteria.length === 0) {
      throw new HttpError(400, 'INVALID_REVIEW_CRITERIA', 'Every rubric criterion must be included.');
    }

    const context = await repository.getReviewContext(ids.classroomId, ids.assignmentId, submissionId);
    if (!context) {
      throw new HttpError(404, 'SUBMISSION_NOT_FOUND', 'Submission was not found.');
    }
    if (context.type === 'SUBMISSION_SUPERSEDED') {
      throw new HttpError(409, 'SUBMISSION_SUPERSEDED', 'This submission is stale or superseded.');
    }
    if (context.type === 'REVIEW_NOT_AVAILABLE') {
      throw new HttpError(409, 'REVIEW_NOT_AVAILABLE', 'This evaluation cannot be reviewed yet.');
    }

    if (input.criteria.length !== context.rubric.length) {
      throw new HttpError(400, 'INVALID_REVIEW_CRITERIA', 'Every rubric criterion must be included exactly once.');
    }

    const byId = new Map(context.rubric.map((criterion) => [String(criterion.id), criterion]));
    const seen = new Set();
    const criteria = input.criteria.map((criterion) => {
      if (!criterion || typeof criterion.rubricCriterionId !== 'string') {
        throw new HttpError(400, 'INVALID_REVIEW_CRITERIA', 'A rubric criterion ID is required.');
      }
      const id = criterion.rubricCriterionId;
      if (seen.has(id) || !byId.has(id)) {
        throw new HttpError(400, 'INVALID_REVIEW_CRITERIA', 'Rubric criteria must be unique and match the assignment.');
      }
      seen.add(id);

      const hundredths = markToHundredths(criterion.finalMark);
      const maxHundredths = markToHundredths(String(byId.get(id).maxMark));
      if (hundredths > maxHundredths) {
        throw new HttpError(400, 'INVALID_FINAL_MARK', 'Final mark cannot exceed the criterion maximum.');
      }
      return {
        rubricCriterionId: id,
        finalMark: formatHundredths(hundredths),
      };
    });

    if (seen.size !== context.rubric.length) {
      throw new HttpError(400, 'INVALID_REVIEW_CRITERIA', 'Every rubric criterion must be included exactly once.');
    }

    const result = await repository.saveReview({
      classroomId: ids.classroomId,
      assignmentId: ids.assignmentId,
      submissionId,
      criteria,
    });
    if (!result) {
      throw new HttpError(404, 'SUBMISSION_NOT_FOUND', 'Submission was not found.');
    }
    if (result.type === 'SUBMISSION_SUPERSEDED') {
      throw new HttpError(409, 'SUBMISSION_SUPERSEDED', 'This submission is stale or superseded.');
    }
    if (result.type === 'REVIEW_NOT_AVAILABLE') {
      throw new HttpError(409, 'REVIEW_NOT_AVAILABLE', 'This evaluation cannot be reviewed yet.');
    }
    return {
      submissionId,
      reviewed: false,
      status: result.status,
      finalCriteria: result.finalCriteria,
      totalFinalMarks: result.totalFinalMarks,
    };
  }

  async function completeReview(user, rawClassroomId, rawAssignmentId, rawSubmissionId) {
    const ids = await requireOwnedAssignment(user, rawClassroomId, rawAssignmentId);
    const submissionId = validateId(rawSubmissionId, 'Submission ID');
    const result = await repository.completeReview(ids.classroomId, ids.assignmentId, submissionId);
    if (!result) {
      throw new HttpError(404, 'SUBMISSION_NOT_FOUND', 'Submission was not found.');
    }
    if (result.type === 'SUBMISSION_SUPERSEDED') {
      throw new HttpError(409, 'SUBMISSION_SUPERSEDED', 'This submission is stale or superseded.');
    }
    if (result.type === 'REVIEW_NOT_AVAILABLE') {
      throw new HttpError(409, 'REVIEW_NOT_AVAILABLE', 'This evaluation cannot be reviewed yet.');
    }
    if (result.type === 'REVIEW_INCOMPLETE') {
      throw new HttpError(409, 'REVIEW_INCOMPLETE', 'Saved marks are required for every rubric criterion.');
    }
    return result.review;
  }

  async function retryEvaluation(user, rawClassroomId, rawAssignmentId, rawSubmissionId) {
    const ids = await requireOwnedAssignment(user, rawClassroomId, rawAssignmentId);
    const submissionId = validateId(rawSubmissionId, 'Submission ID');
    const result = await repository.retryEvaluation(ids.classroomId, ids.assignmentId, submissionId);
    if (!result) {
      throw new HttpError(404, 'SUBMISSION_NOT_FOUND', 'Submission was not found.');
    }
    if (result.type === 'SUBMISSION_SUPERSEDED') {
      throw new HttpError(409, 'SUBMISSION_SUPERSEDED', 'This submission is stale or superseded.');
    }
    if (result.type === 'RESULTS_RELEASED') {
      throw new HttpError(409, 'RESULTS_RELEASED', 'AI evaluation cannot be retried after results have been released.');
    }
    if (result.type === 'ALREADY_REVIEWED') {
      throw new HttpError(409, 'ALREADY_REVIEWED', 'This submission is already marked as reviewed.');
    }
    if (result.type === 'RETRY_NOT_AVAILABLE') {
      throw new HttpError(409, 'RETRY_NOT_AVAILABLE', 'Only evaluations that need attention can be retried.');
    }
    console.log(
      `Evaluation job ${result.jobId} re-queued by teacher ${user.id} (previous error: ${result.previousErrorCode || 'none'}).`,
    );
    return { submissionId, status: 'queued' };
  }

  return {
    retryEvaluation,
    completeReview,
    getReview,
    listAssignmentStatuses,
    saveReview,
  };
}

module.exports = {
  createEvaluationService,
  formatHundredths,
  markToHundredths,
  validateId,
};
