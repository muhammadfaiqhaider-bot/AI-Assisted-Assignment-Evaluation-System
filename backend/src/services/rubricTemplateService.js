const HttpError = require('../middleware/httpError');
const { validateRubric } = require('./assignmentService');

const MAX_DATABASE_ID = 9223372036854775807n;

function validateId(value) {
  const id = String(value);
  if (!/^[1-9]\d{0,18}$/.test(id) || BigInt(id) > MAX_DATABASE_ID) {
    throw new HttpError(400, 'INVALID_ID', 'Template ID must be a positive integer.');
  }
  return id;
}

function validateTemplate(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    throw new HttpError(400, 'INVALID_REQUEST', 'A request body is required.');
  }
  if (typeof input.name !== 'string') {
    throw new HttpError(400, 'INVALID_TEMPLATE_NAME', 'Template name is required.');
  }
  const name = input.name.trim();
  if (!name || name.length > 100) {
    throw new HttpError(400, 'INVALID_TEMPLATE_NAME', 'Template name must contain 1 to 100 characters.');
  }
  return { name, criteria: validateRubric(input.criteria) };
}

// FR-20: templates are teacher-owned copies of criteria. Selecting one copies
// its criteria into an assignment form on the client; nothing links a template
// to an assignment, so editing or deleting a template never changes a rubric.
function createRubricTemplateService(repository) {
  return {
    listTemplates(teacherId) {
      return repository.listForTeacher(teacherId);
    },

    createTemplate(teacherId, input) {
      return repository.create({ teacherId, ...validateTemplate(input) });
    },

    async updateTemplate(teacherId, rawTemplateId, input) {
      const templateId = validateId(rawTemplateId);
      const template = await repository.update(templateId, teacherId, validateTemplate(input));
      if (!template) {
        throw new HttpError(404, 'TEMPLATE_NOT_FOUND', 'Rubric template was not found.');
      }
      return template;
    },

    async deleteTemplate(teacherId, rawTemplateId) {
      const templateId = validateId(rawTemplateId);
      if (!(await repository.remove(templateId, teacherId))) {
        throw new HttpError(404, 'TEMPLATE_NOT_FOUND', 'Rubric template was not found.');
      }
    },
  };
}

module.exports = { createRubricTemplateService };
