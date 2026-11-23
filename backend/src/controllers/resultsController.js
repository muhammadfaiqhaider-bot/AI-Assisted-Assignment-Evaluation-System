function createResultsController(service) {
  return {
    getAssignmentStatus: async (req, res) => {
      const status = await service.getAssignmentStatus(
        req.authenticatedUser,
        req.params.classroomId,
        req.params.assignmentId,
      );
      res.status(200).json(status);
    },

    releaseAssignment: async (req, res) => {
      const result = await service.releaseAssignment(
        req.authenticatedUser,
        req.params.classroomId,
        req.params.assignmentId,
      );
      res.status(200).json(result);
    },

    getStudentResult: async (req, res) => {
      const result = await service.getStudentResult(
        req.authenticatedUser,
        req.params.classroomId,
        req.params.assignmentId,
      );
      res.status(200).json(result);
    },
  };
}

module.exports = createResultsController;
