function createEvaluationController(service) {
  return {
    listAssignmentStatuses: async (req, res) => {
      const students = await service.listAssignmentStatuses(
        req.authenticatedUser,
        req.params.classroomId,
        req.params.assignmentId,
      );
      res.status(200).json({ students });
    },
  };
}

module.exports = createEvaluationController;
