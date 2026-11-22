const assert = require('node:assert/strict');
const express = require('express');
const test = require('node:test');
const classroomControllerFactory = require('../src/controllers/classroomController');
const errorHandler = require('../src/middleware/errorHandler');
const HttpError = require('../src/middleware/httpError');
const createClassroomRouter = require('../src/routes/classroomRoutes');
const { createClassroomService, generateJoinCode } = require('../src/services/classroomService');

const trustedOrigin = 'http://localhost:5173';
const csrfToken = 'a'.repeat(64);
const users = new Map([
  ['1', { id: '1', email: 'teacher@example.test', role: 'Teacher' }],
  ['2', { id: '2', email: 'student@example.test', role: 'Student' }],
  ['3', { id: '3', email: 'other-teacher@example.test', role: 'Teacher' }],
  ['4', { id: '4', email: 'second-student@example.test', role: 'Student' }],
]);
const sessions = new Map([
  ['teacher-session', { userId: '1', role: 'Teacher', csrfToken }],
  ['student-session', { userId: '2', role: 'Student', csrfToken }],
  ['other-teacher-session', { userId: '3', role: 'Teacher', csrfToken }],
  ['second-student-session', { userId: '4', role: 'Student', csrfToken }],
]);

function createMemoryRepository() {
  const classrooms = new Map();
  const memberships = new Map();
  let nextId = 1;

  function getMembers(classroomId) {
    return [...memberships.values()]
      .filter((member) => member.classroomId === String(classroomId))
      .map(({ studentId, joinedAt }) => ({
        id: studentId,
        email: users.get(studentId).email,
        joinedAt,
      }));
  }

  function getClassroom(id) {
    const classroom = classrooms.get(String(id));
    if (!classroom) {
      return null;
    }

    return {
      ...classroom,
      memberCount: getMembers(id).length,
    };
  }

  return {
    async create({ teacherId, name, joinCode }) {
      if ([...classrooms.values()].some((classroom) => classroom.joinCode === joinCode)) {
        const error = new Error('Duplicate classroom code.');
        error.code = '23505';
        error.constraint = 'classrooms_join_code_key';
        throw error;
      }

      const classroom = {
        id: String(nextId++),
        teacherId: String(teacherId),
        name,
        joinCode,
        createdAt: new Date().toISOString(),
      };
      classrooms.set(classroom.id, classroom);
      return getClassroom(classroom.id);
    },

    async listForTeacher(teacherId) {
      return [...classrooms.values()]
        .filter((classroom) => classroom.teacherId === String(teacherId))
        .map((classroom) => getClassroom(classroom.id));
    },

    async listForStudent(studentId) {
      return [...memberships.values()]
        .filter((member) => member.studentId === String(studentId))
        .map((member) => {
          const classroom = classrooms.get(member.classroomId);
          return {
            id: classroom.id,
            name: classroom.name,
            createdAt: classroom.createdAt,
            teacherEmail: users.get(classroom.teacherId).email,
          };
        });
    },

    async findById(id) {
      return getClassroom(id);
    },

    async listMembers(classroomId) {
      return getMembers(classroomId);
    },

    async findByJoinCode(joinCode) {
      const classroom = [...classrooms.values()]
        .find((item) => item.joinCode === joinCode);
      return classroom ? { ...classroom } : null;
    },

    async findMembership(classroomId, studentId) {
      return memberships.get(`${classroomId}:${studentId}`) || null;
    },

    async addMembership(classroomId, studentId) {
      const key = `${classroomId}:${studentId}`;
      if (memberships.has(key)) {
        const error = new Error('Duplicate classroom membership.');
        error.code = '23505';
        error.constraint = 'classroom_memberships_pkey';
        throw error;
      }

      const member = {
        classroomId: String(classroomId),
        studentId: String(studentId),
        joinedAt: new Date().toISOString(),
      };
      memberships.set(key, member);
      return member;
    },

    async updateName(id, teacherId, name) {
      const classroom = classrooms.get(String(id));
      if (!classroom || classroom.teacherId !== String(teacherId)) {
        return null;
      }
      classroom.name = name;
      return getClassroom(id);
    },

    async updateJoinCode(id, teacherId, joinCode) {
      if ([...classrooms.values()].some((item) => item.joinCode === joinCode)) {
        const error = new Error('Duplicate classroom code.');
        error.code = '23505';
        error.constraint = 'classrooms_join_code_key';
        throw error;
      }

      const classroom = classrooms.get(String(id));
      if (!classroom || classroom.teacherId !== String(teacherId)) {
        return null;
      }
      classroom.joinCode = joinCode;
      return getClassroom(id);
    },

    async removeMembership(classroomId, studentId) {
      return memberships.delete(`${classroomId}:${studentId}`);
    },
  };
}

function createTestApp() {
  const classroomRepository = createMemoryRepository();
  const service = createClassroomService(classroomRepository);
  const userRepository = {
    async findById(id) {
      return users.get(String(id)) || null;
    },
  };
  const app = express();

  app.use(express.json());
  app.use((req, res, next) => {
    req.session = sessions.get(req.get('X-Test-Session')) || {};
    next();
  });
  app.use('/api/classrooms', createClassroomRouter(
    classroomControllerFactory(service),
    userRepository,
    [trustedOrigin, 'http://127.0.0.1:5173'],
  ));
  app.use((req, res, next) => {
    next(new HttpError(404, 'NOT_FOUND', 'The requested resource was not found.'));
  });
  app.use(errorHandler);

  return app;
}

async function startServer(app) {
  const server = app.listen(0);
  await new Promise((resolve, reject) => {
    server.once('listening', resolve);
    server.once('error', reject);
  });

  return {
    server,
    baseUrl: `http://127.0.0.1:${server.address().port}`,
  };
}

async function makeRequest(baseUrl, path, {
  method = 'GET',
  session = 'teacher-session',
  origin = trustedOrigin,
  csrf = csrfToken,
  body,
} = {}) {
  const headers = { 'X-Test-Session': session };
  if (origin !== null) {
    headers.Origin = origin;
  }
  if (csrf) {
    headers['X-CSRF-Token'] = csrf;
  }
  if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }

  const response = await fetch(`${baseUrl}${path}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await response.text();

  return {
    response,
    body: text ? JSON.parse(text) : null,
  };
}

test('creates teacher-owned classrooms and validates names and role access', async (t) => {
  const { server, baseUrl } = await startServer(createTestApp());
  t.after(() => new Promise((resolve, reject) => {
    server.close((error) => (error ? reject(error) : resolve()));
  }));

  const created = await makeRequest(baseUrl, '/api/classrooms', {
    method: 'POST',
    body: { name: '  Biology 101  ' },
  });
  assert.equal(created.response.status, 201);
  assert.equal(created.body.classroom.name, 'Biology 101');
  assert.match(created.body.classroom.joinCode, /^[A-HJ-NP-Z2-9]{10}$/);
  assert.equal(created.body.classroom.memberCount, 0);

  const invalidName = await makeRequest(baseUrl, '/api/classrooms', {
    method: 'POST',
    body: { name: '   ' },
  });
  assert.equal(invalidName.response.status, 400);
  assert.equal(invalidName.body.error.code, 'INVALID_CLASSROOM_NAME');

  const studentCreate = await makeRequest(baseUrl, '/api/classrooms', {
    method: 'POST',
    session: 'student-session',
    body: { name: 'Not allowed' },
  });
  assert.equal(studentCreate.response.status, 403);
});

test('students join by code while classroom details remain scoped to members', async (t) => {
  const { server, baseUrl } = await startServer(createTestApp());
  t.after(() => new Promise((resolve, reject) => {
    server.close((error) => (error ? reject(error) : resolve()));
  }));

  const created = await makeRequest(baseUrl, '/api/classrooms', {
    method: 'POST',
    body: { name: 'Chemistry' },
  });
  const classroomId = created.body.classroom.id;
  const code = created.body.classroom.joinCode;

  const invalidCode = await makeRequest(baseUrl, '/api/classrooms/join', {
    method: 'POST',
    session: 'student-session',
    body: { joinCode: 'NOT-A-CODE' },
  });
  assert.equal(invalidCode.response.status, 404);

  const joined = await makeRequest(baseUrl, '/api/classrooms/join', {
    method: 'POST',
    session: 'student-session',
    origin: 'http://127.0.0.1:5173',
    body: { joinCode: code.toLowerCase() },
  });
  assert.equal(joined.response.status, 200);
  assert.equal(joined.body.classroom.name, 'Chemistry');

  const duplicateJoin = await makeRequest(baseUrl, '/api/classrooms/join', {
    method: 'POST',
    session: 'student-session',
    body: { joinCode: code },
  });
  assert.equal(duplicateJoin.response.status, 409);

  const teacherDetails = await makeRequest(baseUrl, `/api/classrooms/${classroomId}`);
  assert.equal(teacherDetails.response.status, 200);
  assert.equal(teacherDetails.body.classroom.members[0].email, 'student@example.test');

  const studentDetails = await makeRequest(baseUrl, `/api/classrooms/${classroomId}`, {
    session: 'student-session',
  });
  assert.equal(studentDetails.response.status, 200);
  assert.equal(studentDetails.body.classroom.joinCode, undefined);
  assert.equal(studentDetails.body.classroom.members, undefined);

  const otherTeacherDetails = await makeRequest(baseUrl, `/api/classrooms/${classroomId}`, {
    session: 'other-teacher-session',
  });
  assert.equal(otherTeacherDetails.response.status, 404);
});

test('teachers can rename classrooms but cannot manage another teacher’s classroom', async (t) => {
  const { server, baseUrl } = await startServer(createTestApp());
  t.after(() => new Promise((resolve, reject) => {
    server.close((error) => (error ? reject(error) : resolve()));
  }));

  const created = await makeRequest(baseUrl, '/api/classrooms', {
    method: 'POST',
    body: { name: 'Original name' },
  });
  const classroomId = created.body.classroom.id;

  const renamed = await makeRequest(baseUrl, `/api/classrooms/${classroomId}`, {
    method: 'PATCH',
    body: { name: 'Updated name' },
  });
  assert.equal(renamed.response.status, 200);
  assert.equal(renamed.body.classroom.name, 'Updated name');

  const otherTeacherRename = await makeRequest(baseUrl, `/api/classrooms/${classroomId}`, {
    method: 'PATCH',
    session: 'other-teacher-session',
    body: { name: 'Stolen name' },
  });
  assert.equal(otherTeacherRename.response.status, 404);

  const studentRename = await makeRequest(baseUrl, `/api/classrooms/${classroomId}`, {
    method: 'PATCH',
    session: 'student-session',
    body: { name: 'Unauthorized' },
  });
  assert.equal(studentRename.response.status, 403);
});

test('regenerating a code invalidates it without removing existing members', async (t) => {
  const { server, baseUrl } = await startServer(createTestApp());
  t.after(() => new Promise((resolve, reject) => {
    server.close((error) => (error ? reject(error) : resolve()));
  }));

  const created = await makeRequest(baseUrl, '/api/classrooms', {
    method: 'POST',
    body: { name: 'Physics' },
  });
  const classroomId = created.body.classroom.id;
  const oldCode = created.body.classroom.joinCode;
  await makeRequest(baseUrl, '/api/classrooms/join', {
    method: 'POST',
    session: 'student-session',
    body: { joinCode: oldCode },
  });

  const regenerated = await makeRequest(baseUrl, `/api/classrooms/${classroomId}/join-code`, {
    method: 'POST',
  });
  const newCode = regenerated.body.classroom.joinCode;
  assert.equal(regenerated.response.status, 200);
  assert.notEqual(newCode, oldCode);

  const oldCodeJoin = await makeRequest(baseUrl, '/api/classrooms/join', {
    method: 'POST',
    session: 'second-student-session',
    body: { joinCode: oldCode },
  });
  assert.equal(oldCodeJoin.response.status, 404);

  const newCodeJoin = await makeRequest(baseUrl, '/api/classrooms/join', {
    method: 'POST',
    session: 'second-student-session',
    body: { joinCode: newCode },
  });
  assert.equal(newCodeJoin.response.status, 200);

  const details = await makeRequest(baseUrl, `/api/classrooms/${classroomId}`);
  assert.equal(details.body.classroom.memberCount, 2);
  assert.equal(details.body.classroom.members.length, 2);
});

test('teachers can remove members and students can leave without exposing foreign classes', async (t) => {
  const { server, baseUrl } = await startServer(createTestApp());
  t.after(() => new Promise((resolve, reject) => {
    server.close((error) => (error ? reject(error) : resolve()));
  }));

  const created = await makeRequest(baseUrl, '/api/classrooms', {
    method: 'POST',
    body: { name: 'Literature' },
  });
  const classroomId = created.body.classroom.id;
  const code = created.body.classroom.joinCode;
  await makeRequest(baseUrl, '/api/classrooms/join', {
    method: 'POST',
    session: 'student-session',
    body: { joinCode: code },
  });
  await makeRequest(baseUrl, '/api/classrooms/join', {
    method: 'POST',
    session: 'second-student-session',
    body: { joinCode: code },
  });

  const remove = await makeRequest(baseUrl, `/api/classrooms/${classroomId}/members/2`, {
    method: 'DELETE',
  });
  assert.equal(remove.response.status, 204);
  assert.equal(remove.body, null);

  const leave = await makeRequest(baseUrl, `/api/classrooms/${classroomId}/membership`, {
    method: 'DELETE',
    session: 'second-student-session',
  });
  assert.equal(leave.response.status, 204);

  const teacherList = await makeRequest(baseUrl, '/api/classrooms');
  assert.equal(teacherList.body.classrooms[0].memberCount, 0);

  const unjoinedDetails = await makeRequest(baseUrl, `/api/classrooms/${classroomId}`, {
    session: 'student-session',
  });
  assert.equal(unjoinedDetails.response.status, 404);

  const unjoinedLeave = await makeRequest(baseUrl, `/api/classrooms/${classroomId}/membership`, {
    method: 'DELETE',
    session: 'second-student-session',
  });
  assert.equal(unjoinedLeave.response.status, 404);
});

test('state-changing classroom requests require trusted origin and session CSRF proof', async (t) => {
  const { server, baseUrl } = await startServer(createTestApp());
  t.after(() => new Promise((resolve, reject) => {
    server.close((error) => (error ? reject(error) : resolve()));
  }));

  const untrustedOrigin = await makeRequest(baseUrl, '/api/classrooms', {
    method: 'POST',
    origin: 'https://untrusted.example',
    body: { name: 'Blocked' },
  });
  const missingCsrf = await makeRequest(baseUrl, '/api/classrooms', {
    method: 'POST',
    csrf: null,
    body: { name: 'Blocked' },
  });

  assert.equal(untrustedOrigin.response.status, 403);
  assert.equal(untrustedOrigin.body.error.code, 'INVALID_ORIGIN');
  assert.equal(missingCsrf.response.status, 403);
  assert.equal(missingCsrf.body.error.code, 'INVALID_CSRF_TOKEN');
});

test('generated join codes use the documented fixed-length alphabet', () => {
  const code = generateJoinCode();

  assert.equal(code.length, 10);
  assert.match(code, /^[A-HJ-NP-Z2-9]{10}$/);
});

test('retries code collisions and never reuses a classroom’s current code', async () => {
  const repository = createMemoryRepository();
  const codes = [
    'ABCDEFGHJK',
    'ABCDEFGHJK',
    'LMNPQRSTUV',
    'LMNPQRSTUV',
    'WXYZ234567',
  ];
  const service = createClassroomService(repository, {
    generateJoinCode: () => codes.shift(),
  });

  await service.createClassroom('1', { name: 'First classroom' });
  const second = await service.createClassroom('1', { name: 'Second classroom' });
  assert.equal(second.joinCode, 'LMNPQRSTUV');

  const regenerated = await service.regenerateJoinCode('1', second.id);
  assert.equal(regenerated.joinCode, 'WXYZ234567');
});
