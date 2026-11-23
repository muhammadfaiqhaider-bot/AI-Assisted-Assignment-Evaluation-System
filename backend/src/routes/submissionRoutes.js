const express = require('express');
const {
  createRequireAuthentication,
  requireRole,
} = require('../middleware/authentication');
const {
  createTrustedOriginValidator,
  requireCsrfToken,
} = require('../middleware/requestSecurity');
const { uploadSubmissionFile } = require('../middleware/uploadValidation');

function createSubmissionRouter(controller, userRepository, trustedOrigin) {
  const router = express.Router();
  const requireAuthentication = createRequireAuthentication(userRepository);
  const validateTrustedOrigin = createTrustedOriginValidator(trustedOrigin);
  const requireStudent = requireRole('Student');
  const requireTeacher = requireRole('Teacher');

  router.post(
    '/:classroomId/assignments/:assignmentId/submissions',
    requireAuthentication,
    requireStudent,
    validateTrustedOrigin,
    requireCsrfToken,
    controller.authorizeUploadTarget,
    uploadSubmissionFile,
    controller.uploadSubmission,
  );

  router.get(
    '/:classroomId/assignments/:assignmentId/submissions/me',
    requireAuthentication,
    requireStudent,
    controller.getMyLatestSubmission,
  );

  router.get(
    '/:classroomId/assignments/:assignmentId/submissions/me/versions',
    requireAuthentication,
    requireStudent,
    controller.listMyVersions,
  );

  router.get(
    '/:classroomId/assignments/:assignmentId/submissions',
    requireAuthentication,
    requireTeacher,
    controller.listAssignmentSubmissions,
  );

  router.get(
    '/:classroomId/assignments/:assignmentId/submissions/:submissionId/download',
    requireAuthentication,
    controller.downloadSubmission,
  );

  router.get(
    '/:classroomId/assignments/:assignmentId/submissions/:submissionId/receipt',
    requireAuthentication,
    controller.downloadSubmissionReceipt,
  );

  return router;
}

module.exports = createSubmissionRouter;
