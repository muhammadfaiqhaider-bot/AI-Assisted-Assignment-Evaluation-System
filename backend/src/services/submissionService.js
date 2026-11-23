const { createHash } = require('node:crypto');
const HttpError = require('../middleware/httpError');
const { validateUploadedFile } = require('../middleware/uploadValidation');
const {
  createStorageKey,
  initializeSubmissionStorage,
  writeSubmission,
  removeSubmission,
  resolveStoragePath,
} = require('./submissionStorageService');
const submissionRepository = require('../repositories/submissionRepository');

function validateId(value, label) {
  const id = String(value);
  if (!/^[1-9]\d{0,18}$/.test(id) || BigInt(id) > 9223372036854775807n) {
    throw new HttpError(400, 'INVALID_ID', `${label} must be a positive integer.`);
  }
  return id;
}

function createSubmissionService(
  repository,
  assignmentRepository,
  classroomRepository,
  storageService = {
    createStorageKey,
    initializeSubmissionStorage,
    writeSubmission,
    removeSubmission,
    resolveStoragePath,
  },
) {
  async function requireVisibleAssignment(user, classroomId, assignmentId) {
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

    const assignment = await assignmentRepository.findById(assignmentId);
    if (!assignment || String(assignment.classroomId) !== String(classroomId)) {
      throw new HttpError(404, 'ASSIGNMENT_NOT_FOUND', 'Assignment was not found.');
    }
    return assignment;
  }

  async function submit(rawClassroomId, rawAssignmentId, student, file) {
    const classroomId = validateId(rawClassroomId, 'Classroom ID');
    const assignmentId = validateId(rawAssignmentId, 'Assignment ID');

    if (!student || student.role !== 'Student') {
      throw new HttpError(403, 'FORBIDDEN', 'You are not allowed to access this resource.');
    }
    const assignment = await requireVisibleAssignment(student, classroomId, assignmentId);
    if (new Date(assignment.deadline).getTime() <= Date.now()) {
      throw new HttpError(
        400,
        'ASSIGNMENT_DEADLINE_PASSED',
        'The assignment deadline has passed.',
      );
    }
    const { extension, mimeType } = validateUploadedFile(file);

    const privateStorage = await storageService.initializeSubmissionStorage();
    const storageKey = storageService.createStorageKey(extension);
    const sha256 = createHash('sha256').update(file.buffer).digest('hex');

    const result = await repository.createAcceptedWithTransaction({
      classroomId,
      assignmentId,
      studentId: student.id,
      originalFilename: file.originalname,
      mimeType,
      fileSizeBytes: file.size,
      sha256,
      storageKey,
      writeFile: () => storageService.writeSubmission(
        privateStorage.root,
        storageKey,
        file.buffer,
      ),
      removeFile: () => storageService.removeSubmission(privateStorage.root, storageKey),
    });

    if (result.type === 'ASSIGNMENT_NOT_FOUND') {
      throw new HttpError(404, 'ASSIGNMENT_NOT_FOUND', 'Assignment was not found.');
    }
    if (result.type === 'MEMBERSHIP_NOT_FOUND') {
      throw new HttpError(404, 'CLASSROOM_NOT_FOUND', 'Classroom was not found.');
    }
    if (result.type === 'DEADLINE_PASSED') {
      throw new HttpError(
        400,
        'ASSIGNMENT_DEADLINE_PASSED',
        'The assignment deadline has passed.',
      );
    }
    if (result.type !== 'CREATED') {
      throw new Error('Submission transaction did not create an accepted submission.');
    }
    return submissionRepository.toPublicSubmission(result.submission);
  }

  async function authorizeUploadTarget(rawClassroomId, rawAssignmentId, student) {
    const classroomId = validateId(rawClassroomId, 'Classroom ID');
    const assignmentId = validateId(rawAssignmentId, 'Assignment ID');
    if (!student || student.role !== 'Student') {
      throw new HttpError(403, 'FORBIDDEN', 'You are not allowed to access this resource.');
    }
    const assignment = await requireVisibleAssignment(
      student,
      classroomId,
      assignmentId,
    );
    if (new Date(assignment.deadline).getTime() <= Date.now()) {
      throw new HttpError(
        400,
        'ASSIGNMENT_DEADLINE_PASSED',
        'The assignment deadline has passed.',
      );
    }
  }

  async function getMyLatest(rawClassroomId, rawAssignmentId, student) {
    const classroomId = validateId(rawClassroomId, 'Classroom ID');
    const assignmentId = validateId(rawAssignmentId, 'Assignment ID');
    await requireVisibleAssignment(student, classroomId, assignmentId);
    const submission = await repository.findAccepted(assignmentId, student.id);
    return submission ? submissionRepository.toPublicSubmission(submission) : null;
  }

  async function listMyVersions(rawClassroomId, rawAssignmentId, student) {
    const classroomId = validateId(rawClassroomId, 'Classroom ID');
    const assignmentId = validateId(rawAssignmentId, 'Assignment ID');
    await requireVisibleAssignment(student, classroomId, assignmentId);
    const versions = await repository.listVersions(assignmentId, student.id);
    return versions.map((version) => ({
      ...submissionRepository.toPublicSubmission(version),
      hasReceipt: true,
    }));
  }

  async function listForTeacher(rawClassroomId, rawAssignmentId, teacher) {
    const classroomId = validateId(rawClassroomId, 'Classroom ID');
    const assignmentId = validateId(rawAssignmentId, 'Assignment ID');
    await requireVisibleAssignment(teacher, classroomId, assignmentId);
    const assignment = await assignmentRepository.findById(assignmentId);
    return {
      assignment: {
        id: String(assignment.id),
        title: assignment.title,
        deadline: assignment.deadline,
      },
      students: await repository.listTeacherRoster(classroomId, assignmentId),
    };
  }

  async function authorizeSubmission(rawClassroomId, rawAssignmentId, rawSubmissionId, user, options = {}) {
    const classroomId = validateId(rawClassroomId, 'Classroom ID');
    const assignmentId = validateId(rawAssignmentId, 'Assignment ID');
    const submissionId = validateId(rawSubmissionId, 'Submission ID');
    await requireVisibleAssignment(user, classroomId, assignmentId);

    // FR-09: every accepted version keeps its receipt, so receipts may be
    // read for superseded versions. File downloads stay limited to the
    // current eligible version.
    const submission = options.includeSuperseded
      ? await repository.findById(submissionId)
      : await repository.findEligibleById(submissionId);
    if (
      !submission
      || String(submission.assignmentId) !== String(assignmentId)
    ) {
      throw new HttpError(404, 'SUBMISSION_NOT_FOUND', 'Submission was not found.');
    }
    if (user.role === 'Student' && String(submission.studentId) !== String(user.id)) {
      throw new HttpError(403, 'FORBIDDEN', 'You are not allowed to access this resource.');
    }
    return submission;
  }

  async function getDownload(rawClassroomId, rawAssignmentId, rawSubmissionId, user) {
    const submission = await authorizeSubmission(
      rawClassroomId,
      rawAssignmentId,
      rawSubmissionId,
      user,
    );
    const privateStorage = await storageService.initializeSubmissionStorage();
    const storagePath = storageService.resolveStoragePath(
      privateStorage.root,
      submission.storageKey,
    );
    return { submission, storagePath };
  }

  async function getReceipt(rawClassroomId, rawAssignmentId, rawSubmissionId, user) {
    const submission = await authorizeSubmission(
      rawClassroomId,
      rawAssignmentId,
      rawSubmissionId,
      user,
      { includeSuperseded: true },
    );
    const assignment = await assignmentRepository.findById(submission.assignmentId);
    return {
      submission: submissionRepository.toPublicSubmission(submission),
      assignmentTitle: assignment ? assignment.title : 'Assignment',
    };
  }

  async function getAssignmentTitle(rawAssignmentId) {
    const assignmentId = validateId(rawAssignmentId, 'Assignment ID');
    const assignment = await assignmentRepository.findById(assignmentId);
    return assignment ? { title: assignment.title } : null;
  }

  return {
    authorizeUploadTarget,
    getDownload,
    getReceipt,
    getAssignmentTitle,
    getMyLatest,
    listMyVersions,
    listForTeacher,
    submit,
  };
}

module.exports = {
  createSubmissionService,
  validateId,
};
