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

    exportReleasedResults: async (req, res) => {
      const { filename, csv } = await service.exportReleasedResults(
        req.authenticatedUser,
        req.params.classroomId,
        req.params.assignmentId,
      );
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
      res.setHeader('Cache-Control', 'no-store');
      res.status(200).send(csv);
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
