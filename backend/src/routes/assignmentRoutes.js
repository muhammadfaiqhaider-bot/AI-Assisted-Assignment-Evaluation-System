const express = require('express');
const { createRequireAuthentication } = require('../middleware/authentication');
const { requireRole } = require('../middleware/authentication');
const {
  createTrustedOriginValidator,
  requireCsrfToken,
} = require('../middleware/requestSecurity');

function createAssignmentRouter(controller, userRepository, trustedOrigin) {
  const router = express.Router();
  const requireAuthentication = createRequireAuthentication(userRepository);
  const validateTrustedOrigin = createTrustedOriginValidator(trustedOrigin);
  const requireTeacher = requireRole('Teacher');
  const teacherWrite = [requireTeacher, validateTrustedOrigin, requireCsrfToken];

  router.use(requireAuthentication);
  router.post('/:classroomId/assignments', ...teacherWrite, controller.create);
  router.get('/:classroomId/assignments', controller.list);
  router.get('/:classroomId/assignments/:assignmentId', controller.get);
  router.patch('/:classroomId/assignments/:assignmentId', ...teacherWrite, controller.update);

  return router;
}

module.exports = createAssignmentRouter;
