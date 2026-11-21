function createAssignmentController(service) {
  return {
    create: async (req, res) => {
      const assignment = await service.createAssignment(
        req.authenticatedUser.id,
        req.params.classroomId,
        req.body,
      );
      res.status(201).json({ assignment });
    },
    list: async (req, res) => {
      const assignments = await service.listAssignments(
        req.authenticatedUser,
        req.params.classroomId,
      );
      res.status(200).json({ assignments });
    },
    get: async (req, res) => {
      const assignment = await service.getAssignment(
        req.authenticatedUser,
        req.params.classroomId,
        req.params.assignmentId,
      );
      res.status(200).json({ assignment });
    },
    update: async (req, res) => {
      const assignment = await service.updateAssignment(
        req.authenticatedUser.id,
        req.params.classroomId,
        req.params.assignmentId,
        req.body,
      );
      res.status(200).json({ assignment });
    },
  };
}

module.exports = createAssignmentController;
