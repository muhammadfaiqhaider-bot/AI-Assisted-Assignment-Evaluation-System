function createClassroomController(service) {
  return {
    create: async (req, res) => {
      const classroom = await service.createClassroom(req.authenticatedUser.id, req.body);
      res.status(201).json({ classroom });
    },

    list: async (req, res) => {
      const classrooms = await service.listClassrooms(req.authenticatedUser);
      res.status(200).json({ classrooms });
    },

    get: async (req, res) => {
      const classroom = await service.getClassroom(req.authenticatedUser, req.params.id);
      res.status(200).json({ classroom });
    },

    join: async (req, res) => {
      const classroom = await service.joinClassroom(req.authenticatedUser.id, req.body);
      res.status(200).json({ classroom });
    },

    rename: async (req, res) => {
      const classroom = await service.renameClassroom(
        req.authenticatedUser.id,
        req.params.id,
        req.body,
      );
      res.status(200).json({ classroom });
    },

    regenerateCode: async (req, res) => {
      const classroom = await service.regenerateJoinCode(
        req.authenticatedUser.id,
        req.params.id,
      );
      res.status(200).json({ classroom });
    },

    removeStudent: async (req, res) => {
      await service.removeStudent(
        req.authenticatedUser.id,
        req.params.id,
        req.params.studentId,
      );
      res.status(204).end();
    },

    leave: async (req, res) => {
      await service.leaveClassroom(req.authenticatedUser.id, req.params.id);
      res.status(204).end();
    },
  };
}

module.exports = createClassroomController;
