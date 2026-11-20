const database = require('../config/database');

async function create({ email, passwordHash, role }) {
  const result = await database.query(
    `INSERT INTO users (email, password_hash, role)
     VALUES ($1, $2, $3)
     RETURNING id, email, role`,
    [email, passwordHash, role],
  );

  return result.rows[0];
}

async function findByEmail(email) {
  const result = await database.query(
    `SELECT id, email, password_hash AS "passwordHash", role
     FROM users
     WHERE email = $1`,
    [email],
  );

  return result.rows[0] || null;
}

async function findById(id) {
  const result = await database.query(
    'SELECT id, email, role FROM users WHERE id = $1',
    [id],
  );

  return result.rows[0] || null;
}

module.exports = {
  create,
  findByEmail,
  findById,
};
