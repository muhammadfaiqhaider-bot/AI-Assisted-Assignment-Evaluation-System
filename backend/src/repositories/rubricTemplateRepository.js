const database = require('../config/database');

function normalizeTemplate(row, criteria) {
  return {
    id: String(row.id),
    name: row.name,
    criteria: criteria.map((criterion) => ({
      name: criterion.name,
      description: criterion.description,
      maxMark: Number(criterion.maxMark),
    })),
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

async function findCriteria(queryable, templateIds) {
  if (!templateIds.length) {
    return new Map();
  }
  const result = await queryable.query(
    `SELECT template_id AS "templateId", name, description,
            max_mark AS "maxMark", position
     FROM rubric_template_criteria
     WHERE template_id = ANY($1::BIGINT[])
     ORDER BY template_id, position, id`,
    [templateIds],
  );
  const byTemplate = new Map(templateIds.map((id) => [String(id), []]));
  for (const row of result.rows) {
    byTemplate.get(String(row.templateId)).push(row);
  }
  return byTemplate;
}

async function listForTeacher(teacherId) {
  const result = await database.query(
    `SELECT id, name, created_at AS "createdAt", updated_at AS "updatedAt"
     FROM rubric_templates
     WHERE teacher_id = $1
     ORDER BY name, id`,
    [teacherId],
  );
  const criteria = await findCriteria(database, result.rows.map((row) => row.id));
  return result.rows.map((row) => normalizeTemplate(row, criteria.get(String(row.id))));
}

async function insertCriteria(client, templateId, criteria) {
  for (let index = 0; index < criteria.length; index += 1) {
    const criterion = criteria[index];
    await client.query(
      `INSERT INTO rubric_template_criteria
         (template_id, name, description, max_mark, position)
       VALUES ($1, $2, $3, $4, $5)`,
      [templateId, criterion.name, criterion.description, criterion.maxMark, index + 1],
    );
  }
}

async function create({ teacherId, name, criteria }) {
  const client = await database.connect();
  try {
    await client.query('BEGIN');
    const inserted = await client.query(
      `INSERT INTO rubric_templates (teacher_id, name)
       VALUES ($1, $2)
       RETURNING id, name, created_at AS "createdAt", updated_at AS "updatedAt"`,
      [teacherId, name],
    );
    await insertCriteria(client, inserted.rows[0].id, criteria);
    const saved = await findCriteria(client, [inserted.rows[0].id]);
    await client.query('COMMIT');
    return normalizeTemplate(inserted.rows[0], saved.get(String(inserted.rows[0].id)));
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    throw error;
  } finally {
    client.release();
  }
}

async function update(id, teacherId, { name, criteria }) {
  const client = await database.connect();
  try {
    await client.query('BEGIN');
    const updated = await client.query(
      `UPDATE rubric_templates
       SET name = $3, updated_at = NOW()
       WHERE id = $1 AND teacher_id = $2
       RETURNING id, name, created_at AS "createdAt", updated_at AS "updatedAt"`,
      [id, teacherId, name],
    );
    if (!updated.rows[0]) {
      await client.query('ROLLBACK');
      return null;
    }
    await client.query('DELETE FROM rubric_template_criteria WHERE template_id = $1', [id]);
    await insertCriteria(client, id, criteria);
    const saved = await findCriteria(client, [updated.rows[0].id]);
    await client.query('COMMIT');
    return normalizeTemplate(updated.rows[0], saved.get(String(updated.rows[0].id)));
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    throw error;
  } finally {
    client.release();
  }
}

async function remove(id, teacherId) {
  const result = await database.query(
    'DELETE FROM rubric_templates WHERE id = $1 AND teacher_id = $2',
    [id, teacherId],
  );
  return result.rowCount > 0;
}

module.exports = {
  create,
  listForTeacher,
  remove,
  update,
};
