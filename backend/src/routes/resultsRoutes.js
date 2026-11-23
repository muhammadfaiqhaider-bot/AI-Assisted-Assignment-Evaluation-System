const express = require('express');
const { createRequireAuthentication, requireRole } = require('../middleware/authentication');
const {
  createTrustedOriginValidator,
  requireCsrfToken,
} = require('../middleware/requestSecurity');

function createResultsRouter(controller, userRepository, trustedOrigin) {
  const router = express.Router();
  const requireAuthentication = createRequireAuthentication(userRepository);
  const validateTrustedOrigin = createTrustedOriginValidator(trustedOrigin);
  const requireTeacher = requireRole('Teacher');
  const requireStudent = requireRole('Student');

  router.get(
    '/:classroomId/assignments/:assignmentId/results',
    requireAuthentication,
    requireTeacher,
    controller.getAssignmentStatus,
  );
  router.post(
    '/:classroomId/assignments/:assignmentId/results/release',
    requireAuthentication,
    requireTeacher,
    validateTrustedOrigin,
    requireCsrfToken,
    controller.releaseAssignment,
  );
  router.get(
    '/:classroomId/assignments/:assignmentId/results/export',
    requireAuthentication,
    requireTeacher,
    controller.exportReleasedResults,
  );
  router.get(
    '/:classroomId/assignments/:assignmentId/results/me',
    requireAuthentication,
    requireStudent,
    controller.getStudentResult,
  );

  return router;
}

module.exports = createResultsRouter;
