function createRubricTemplateController(service) {
  return {
    list: async (req, res) => {
      const templates = await service.listTemplates(req.authenticatedUser.id);
      res.status(200).json({ templates });
    },
    create: async (req, res) => {
      const template = await service.createTemplate(req.authenticatedUser.id, req.body);
      res.status(201).json({ template });
    },
    update: async (req, res) => {
      const template = await service.updateTemplate(
        req.authenticatedUser.id,
        req.params.templateId,
        req.body,
      );
      res.status(200).json({ template });
    },
    remove: async (req, res) => {
      await service.deleteTemplate(req.authenticatedUser.id, req.params.templateId);
      res.status(204).end();
    },
  };
}

module.exports = createRubricTemplateController;
