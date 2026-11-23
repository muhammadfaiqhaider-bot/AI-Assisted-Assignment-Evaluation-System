const express = require('express');
const { createRequireAuthentication, requireRole } = require('../middleware/authentication');
const {
  createTrustedOriginValidator,
  requireCsrfToken,
} = require('../middleware/requestSecurity');

function createEvaluationRouter(controller, userRepository, trustedOrigin) {
  const router = express.Router();
  const requireAuthentication = createRequireAuthentication(userRepository);
  const validateTrustedOrigin = createTrustedOriginValidator(trustedOrigin);
  const requireTeacher = requireRole('Teacher');
  const teacherWrite = [requireTeacher, validateTrustedOrigin, requireCsrfToken];

  router.get(
    '/:classroomId/assignments/:assignmentId/evaluations',
    requireAuthentication,
    requireTeacher,
    controller.listAssignmentStatuses,
  );
  router.get(
    '/:classroomId/assignments/:assignmentId/evaluations/:submissionId/review',
    requireAuthentication,
    requireTeacher,
    controller.getReview,
  );
  router.patch(
    '/:classroomId/assignments/:assignmentId/evaluations/:submissionId/review',
    requireAuthentication,
    ...teacherWrite,
    controller.saveReview,
  );
  router.post(
    '/:classroomId/assignments/:assignmentId/evaluations/:submissionId/review/complete',
    requireAuthentication,
    ...teacherWrite,
    controller.completeReview,
  );
  router.post(
    '/:classroomId/assignments/:assignmentId/evaluations/:submissionId/retry',
    requireAuthentication,
    ...teacherWrite,
    controller.retryEvaluation,
  );

  return router;
}

module.exports = createEvaluationRouter;
