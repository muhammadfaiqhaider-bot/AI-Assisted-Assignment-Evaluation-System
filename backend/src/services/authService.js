const argon2 = require('argon2');
const HttpError = require('../middleware/httpError');
const userRepository = require('../repositories/userRepository');

const VALID_ROLES = new Set(['Teacher', 'Student']);
const ARGON2_OPTIONS = {
  type: argon2.argon2id,
  memoryCost: 19456,
  timeCost: 2,
  parallelism: 1,
};

function validateCredentials(input, includeRole) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    throw new HttpError(400, 'INVALID_INPUT', 'A JSON object is required.');
  }

  const email = typeof input.email === 'string' ? input.email.trim().toLowerCase() : '';
  const password = typeof input.password === 'string' ? input.password : '';

  if (
    email.length > 254
    || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
    || password.length === 0
    || password.length > 1024
  ) {
    throw new HttpError(400, 'INVALID_INPUT', 'A valid email and password are required.');
  }

  if (includeRole && !VALID_ROLES.has(input.role)) {
    throw new HttpError(400, 'INVALID_ROLE', 'Role must be Teacher or Student.');
  }

  return { email, password, role: input.role };
}

async function register(input) {
  const { email, password, role } = validateCredentials(input, true);
  const passwordHash = await argon2.hash(password, ARGON2_OPTIONS);

  try {
    return await userRepository.create({ email, passwordHash, role });
  } catch (error) {
    if (error.code === '23505') {
      throw new HttpError(409, 'EMAIL_ALREADY_REGISTERED', 'An account with this email already exists.');
    }

    throw error;
  }
}

async function authenticate(input) {
  const { email, password } = validateCredentials(input, false);
  const account = await userRepository.findByEmail(email);

  if (!account || !(await argon2.verify(account.passwordHash, password))) {
    throw new HttpError(401, 'INVALID_CREDENTIALS', 'Email or password is incorrect.');
  }

  return {
    id: account.id,
    email: account.email,
    role: account.role,
  };
}

module.exports = {
  authenticate,
  register,
  validateCredentials,
};
