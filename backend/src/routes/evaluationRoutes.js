const express = require('express');
const { createRequireAuthentication, requireRole } = require('../middleware/authentication');

function createEvaluationRouter(controller, userRepository) {
  const router = express.Router();
  const requireAuthentication = createRequireAuthentication(userRepository);

  router.get(
    '/:classroomId/assignments/:assignmentId/evaluations',
    requireAuthentication,
    requireRole('Teacher'),
    controller.listAssignmentStatuses,
  );

  return router;
}

module.exports = createEvaluationRouter;
