const express = require('express');
const { createRequireAuthentication, requireRole } = require('../middleware/authentication');
const {
  createTrustedOriginValidator,
  requireCsrfToken,
} = require('../middleware/requestSecurity');

function createRubricTemplateRouter(controller, userRepository, trustedOrigin) {
  const router = express.Router();
  const requireAuthentication = createRequireAuthentication(userRepository);
  const validateTrustedOrigin = createTrustedOriginValidator(trustedOrigin);
  const requireTeacher = requireRole('Teacher');
  const teacherWrite = [requireTeacher, validateTrustedOrigin, requireCsrfToken];

  router.use(requireAuthentication);
  router.get('/', requireTeacher, controller.list);
  router.post('/', ...teacherWrite, controller.create);
  router.patch('/:templateId', ...teacherWrite, controller.update);
  router.delete('/:templateId', ...teacherWrite, controller.remove);

  return router;
}

module.exports = createRubricTemplateRouter;
