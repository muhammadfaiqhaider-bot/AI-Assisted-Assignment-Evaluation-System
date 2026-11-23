function createEvaluationController(service) {
  return {
    listAssignmentStatuses: async (req, res) => {
      const roster = await service.listAssignmentStatuses(
        req.authenticatedUser,
        req.params.classroomId,
        req.params.assignmentId,
      );
      res.status(200).json(roster);
    },

    getReview: async (req, res) => {
      const review = await service.getReview(
        req.authenticatedUser,
        req.params.classroomId,
        req.params.assignmentId,
        req.params.submissionId,
      );
      res.status(200).json({ review });
    },

    saveReview: async (req, res) => {
      const review = await service.saveReview(
        req.authenticatedUser,
        req.params.classroomId,
        req.params.assignmentId,
        req.params.submissionId,
        req.body,
      );
      res.status(200).json({ review });
    },

    retryEvaluation: async (req, res) => {
      const job = await service.retryEvaluation(
        req.authenticatedUser,
        req.params.classroomId,
        req.params.assignmentId,
        req.params.submissionId,
      );
      res.status(200).json({ job });
    },

    completeReview: async (req, res) => {
      const review = await service.completeReview(
        req.authenticatedUser,
        req.params.classroomId,
        req.params.assignmentId,
        req.params.submissionId,
      );
      res.status(200).json({ review });
    },
  };
}

module.exports = createEvaluationController;
