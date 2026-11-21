const express = require('express');
const { createRequireAuthentication, requireRole } = require('../middleware/authentication');
const {
  createTrustedOriginValidator,
  requireCsrfToken,
} = require('../middleware/requestSecurity');

function createClassroomRouter(controller, userRepository, trustedOrigin) {
  const router = express.Router();
  const requireAuthentication = createRequireAuthentication(userRepository);
  const validateTrustedOrigin = createTrustedOriginValidator(trustedOrigin);
  const requireTeacher = requireRole('Teacher');
  const requireStudent = requireRole('Student');
  const requireTeacherChange = [requireTeacher, validateTrustedOrigin, requireCsrfToken];
  const requireStudentChange = [requireStudent, validateTrustedOrigin, requireCsrfToken];

  router.use(requireAuthentication);
  router.get('/', controller.list);
  router.post('/', ...requireTeacherChange, controller.create);
  router.post('/join', ...requireStudentChange, controller.join);
  router.get('/:id', controller.get);
  router.patch('/:id', ...requireTeacherChange, controller.rename);
  router.post('/:id/join-code', ...requireTeacherChange, controller.regenerateCode);
  router.delete('/:id/members/:studentId', ...requireTeacherChange, controller.removeStudent);
  router.delete('/:id/membership', ...requireStudentChange, controller.leave);

  return router;
}

module.exports = createClassroomRouter;
