const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const express = require('express');
const test = require('node:test');

const assignmentControllerFactory = require('../src/controllers/assignmentController');
const HttpError = require('../src/middleware/httpError');
const errorHandler = require('../src/middleware/errorHandler');
const createAssignmentRouter = require('../src/routes/assignmentRoutes');
const { createAssignmentService } = require('../src/services/assignmentService');

const trustedOrigin = 'http://localhost:5173';
const csrfToken = 'a'.repeat(64);
const users = new Map([
  ['1', { id: '1', email: 'assignment-owner@example.test', role: 'Teacher' }],
  ['2', { id: '2', email: 'assignment-student@example.test', role: 'Student' }],
  ['3', { id: '3', email: 'assignment-other@example.test', role: 'Teacher' }],
]);
const sessions = new Map([
  ['teacher-session', { userId: '1', role: 'Teacher', csrfToken }],
  ['student-session', { userId: '2', role: 'Student', csrfToken }],
  ['other-teacher-session', { userId: '3', role: 'Teacher', csrfToken }],
]);

function createUnitRepositories() {
  const classrooms = new Map([
    ['1', { id: '1', teacherId: '1', name: 'Owned classroom' }],
  ]);
  const memberships = new Map([['1:2', { classroomId: '1', studentId: '2' }]]);
  const assignments = new Map();
  let nextId = 1;

  const classroomRepository = {
    async findById(id) {
      return classrooms.get(String(id)) || null;
    },
    async findMembership(classroomId, studentId) {
      return memberships.get(`${classroomId}:${studentId}`) || null;
    },
  };

  const assignmentRepository = {
    async create({ classroomId, title, description, deadline, rubric }) {
      const id = String(nextId++);
      const criteria = rubric.map((criterion, index) => ({
        id: String(index + 1),
        name: criterion.name,
        description: criterion.description,
        maxMark: criterion.maxMark,
        position: index + 1,
      }));
      const assignment = {
        id,
        classroomId: String(classroomId),
        title,
        description,
        deadline,
        rubricLockedAt: null,
        totalMarks: criteria.reduce((sum, criterion) => sum + criterion.maxMark, 0),
        rubric: criteria,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      assignments.set(id, assignment);
      return assignment;
    },
    async findById(id) {
      return assignments.get(String(id)) || null;
    },
    async listForClassroom(classroomId) {
      return [...assignments.values()].filter((item) => item.classroomId === String(classroomId));
    },
    async update(id, classroomId, input) {
      const existing = assignments.get(String(id));
      if (!existing || existing.classroomId !== String(classroomId)) {
        return null;
      }
      if (input.rubric !== undefined && existing.rubricLockedAt) {
        return { locked: true };
      }
      existing.title = input.title;
      existing.description = input.description;
      existing.deadline = input.deadline;
      if (input.rubric !== undefined) {
        existing.rubric = input.rubric.map((criterion, index) => ({
          id: String(index + 1),
          name: criterion.name,
          description: criterion.description,
          maxMark: criterion.maxMark,
          position: index + 1,
        }));
        existing.totalMarks = existing.rubric.reduce((sum, criterion) => sum + criterion.maxMark, 0);
      }
      existing.updatedAt = new Date().toISOString();
      return existing;
    },
  };

  return { assignmentRepository, classroomRepository };
}

function createUnitApp() {
  const { assignmentRepository, classroomRepository } = createUnitRepositories();
  const service = createAssignmentService(assignmentRepository, classroomRepository);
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
  app.use('/api/classrooms', createAssignmentRouter(
    assignmentControllerFactory(service),
    userRepository,
    trustedOrigin,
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

async function makeRequest(baseUrl, pathname, {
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
  const response = await fetch(`${baseUrl}${pathname}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await response.text();
  return { response, body: text ? JSON.parse(text) : null };
}

test('assignment unit API validates ownership, rubric marks, totals and future deadlines', async (t) => {
  const { server, baseUrl } = await startServer(createUnitApp());
  t.after(() => new Promise((resolve, reject) => {
    server.close((error) => (error ? reject(error) : resolve()));
  }));

  const future = new Date(Date.now() + 86400000).toISOString();
  const created = await makeRequest(baseUrl, '/api/classrooms/1/assignments', {
    method: 'POST',
    body: {
      title: 'Algorithms',
      description: 'Analysis task',
      deadline: future,
      rubric: [
        { name: 'Correctness', description: 'Works', maxMark: 60.25 },
        { name: 'Style', maxMark: 39.75 },
      ],
    },
  });
  assert.equal(created.response.status, 201);
  assert.equal(created.body.assignment.totalMarks, 100);

  const negative = await makeRequest(baseUrl, '/api/classrooms/1/assignments', {
    method: 'POST',
    body: { title: 'Bad', deadline: future, rubric: [{ name: 'Bad', maxMark: -1 }] },
  });
  assert.equal(negative.response.status, 400);
  assert.equal(negative.body.error.code, 'INVALID_MAX_MARK');

  const past = await makeRequest(baseUrl, '/api/classrooms/1/assignments', {
    method: 'POST',
    body: { title: 'Past', deadline: '2020-01-01T00:00:00.000Z', rubric: [{ name: 'A', maxMark: 1 }] },
  });
  assert.equal(past.response.status, 400);
  assert.equal(past.body.error.code, 'INVALID_ASSIGNMENT_DEADLINE');

  const otherOwner = await makeRequest(baseUrl, '/api/classrooms/1/assignments', {
    method: 'POST',
    session: 'other-teacher-session',
    body: { title: 'No', deadline: future, rubric: [{ name: 'A', maxMark: 1 }] },
  });
  assert.equal(otherOwner.response.status, 404);

  const studentCreate = await makeRequest(baseUrl, '/api/classrooms/1/assignments', {
    method: 'POST',
    session: 'student-session',
    body: { title: 'No', deadline: future, rubric: [{ name: 'A', maxMark: 1 }] },
  });
  assert.equal(studentCreate.response.status, 403);

  const wrongOrigin = await makeRequest(baseUrl, '/api/classrooms/1/assignments', {
    method: 'POST',
    origin: 'https://evil.example',
    body: { title: 'No', deadline: future, rubric: [{ name: 'A', maxMark: 1 }] },
  });
  assert.equal(wrongOrigin.response.status, 403);

  const missingCsrf = await makeRequest(baseUrl, '/api/classrooms/1/assignments', {
    method: 'POST',
    csrf: null,
    body: { title: 'No', deadline: future, rubric: [{ name: 'A', maxMark: 1 }] },
  });
  assert.equal(missingCsrf.response.status, 403);
});

test('assignment service replaces unlocked rubrics and preserves edit deadline rules', async () => {
  const { assignmentRepository, classroomRepository } = createUnitRepositories();
  const service = createAssignmentService(assignmentRepository, classroomRepository);
  const created = await service.createAssignment('1', '1', {
    title: 'Assignment',
    deadline: new Date(Date.now() + 86400000).toISOString(),
    rubric: [{ name: 'A', maxMark: 10.5 }],
  });

  const updated = await service.updateAssignment('1', '1', created.id, {
    deadline: '2020-01-01T00:00:00.000Z',
    rubric: [{ name: 'B', description: 'Fractional', maxMark: 12.25 }],
  });
  assert.equal(updated.deadline, '2020-01-01T00:00:00.000Z');
  assert.equal(updated.totalMarks, 12.25);
});

test('assignment repository unit test can model locked rubric rejection', async () => {
  const { assignmentRepository, classroomRepository } = createUnitRepositories();
  const service = createAssignmentService(assignmentRepository, classroomRepository);
  const created = await service.createAssignment('1', '1', {
    title: 'Locked later',
    deadline: new Date(Date.now() + 86400000).toISOString(),
    rubric: [{ name: 'A', maxMark: 10 }],
  });
  created.rubricLockedAt = new Date().toISOString();

  await assert.rejects(
    () => service.updateAssignment('1', '1', created.id, { rubric: [{ name: 'B', maxMark: 20 }] }),
    (error) => error.statusCode === 409 && error.code === 'RUBRIC_LOCKED',
  );
});

test('assignment API integration uses PostgreSQL and cleans its test rows', { skip: !process.env.DATABASE_URL }, async (t) => {
  const database = require('../src/config/database');
  const classroomRepository = require('../src/repositories/classroomRepository');
  const assignmentRepository = require('../src/repositories/assignmentRepository');

  for (const name of ['001_create_s01_tables.sql', '002_create_s02_classrooms.sql', '003_create_s03_assignments.sql']) {
    await database.query(fs.readFileSync(path.join(__dirname, '..', 'migrations', name), 'utf8'));
  }

  const suffix = `${Date.now()}-${process.pid}`;
  const joinCode = `S3${[...String(Date.now()).slice(-8)]
    .map((digit) => '23456789'[Number(digit) % 8])
    .join('')}`;
  const teacherEmail = `slice03-teacher-${suffix}@example.test`;
  const studentEmail = `slice03-student-${suffix}@example.test`;
  let teacherId;
  let studentId;
  let classroomId;

  t.after(async () => {
    if (classroomId) {
      await database.query('DELETE FROM assignments WHERE classroom_id = $1', [classroomId]);
      await database.query('DELETE FROM classroom_memberships WHERE classroom_id = $1', [classroomId]);
      await database.query('DELETE FROM classrooms WHERE id = $1', [classroomId]);
    }
    if (studentId) {
      await database.query('DELETE FROM users WHERE id = $1', [studentId]);
    }
    if (teacherId) {
      await database.query('DELETE FROM users WHERE id = $1', [teacherId]);
    }
  });

  const teacher = await database.query(
    `INSERT INTO users (email, password_hash, role)
     VALUES ($1, 'test-only', 'Teacher') RETURNING id`,
    [teacherEmail],
  );
  teacherId = String(teacher.rows[0].id);
  const student = await database.query(
    `INSERT INTO users (email, password_hash, role)
     VALUES ($1, 'test-only', 'Student') RETURNING id`,
    [studentEmail],
  );
  studentId = String(student.rows[0].id);
  const classroom = await database.query(
    `INSERT INTO classrooms (teacher_id, name, join_code)
     VALUES ($1, $2, $3) RETURNING id`,
    [teacherId, `Slice 03 ${suffix}`, joinCode],
  );
  classroomId = String(classroom.rows[0].id);

  const realUsers = new Map([
    [teacherId, { id: teacherId, email: teacherEmail, role: 'Teacher' }],
    [studentId, { id: studentId, email: studentEmail, role: 'Student' }],
  ]);
  const realSessions = new Map([
    ['teacher-session', { userId: teacherId, role: 'Teacher', csrfToken }],
    ['student-session', { userId: studentId, role: 'Student', csrfToken }],
  ]);
  const service = createAssignmentService(assignmentRepository, classroomRepository);
  const app = express();
  app.use(express.json());
  app.use((req, res, next) => {
    req.session = realSessions.get(req.get('X-Test-Session')) || {};
    next();
  });
  app.use('/api/classrooms', createAssignmentRouter(
    assignmentControllerFactory(service),
    { async findById(id) { return realUsers.get(String(id)) || null; } },
    trustedOrigin,
  ));
  app.use((req, res, next) => {
    next(new HttpError(404, 'NOT_FOUND', 'The requested resource was not found.'));
  });
  app.use(errorHandler);

  const { server, baseUrl } = await startServer(app);
  t.after(() => new Promise((resolve, reject) => {
    server.close((error) => (error ? reject(error) : resolve()));
  }));

  const future = new Date(Date.now() + 86400000).toISOString();
  const created = await makeRequest(baseUrl, `/api/classrooms/${classroomId}/assignments`, {
    method: 'POST',
    body: {
      title: 'PostgreSQL Assignment',
      description: 'Created by integration test',
      deadline: future,
      rubric: [
        { name: 'Implementation', description: 'Correct', maxMark: 70.5 },
        { name: 'Testing', maxMark: 29.5 },
      ],
    },
  });
  assert.equal(created.response.status, 201);
  assert.equal(created.body.assignment.totalMarks, 100);

  const listed = await makeRequest(baseUrl, `/api/classrooms/${classroomId}/assignments`);
  assert.equal(listed.response.status, 200);
  assert.equal(listed.body.assignments.length, 1);

  const pastEdit = await makeRequest(
    baseUrl,
    `/api/classrooms/${classroomId}/assignments/${created.body.assignment.id}`,
    {
      method: 'PATCH',
      body: { deadline: '2020-01-01T00:00:00.000Z' },
    },
  );
  assert.equal(pastEdit.response.status, 200);

  const replaced = await makeRequest(
    baseUrl,
    `/api/classrooms/${classroomId}/assignments/${created.body.assignment.id}`,
    {
      method: 'PATCH',
      body: { rubric: [{ name: 'Replacement', maxMark: 42.25 }] },
    },
  );
  assert.equal(replaced.response.status, 200);
  assert.equal(replaced.body.assignment.totalMarks, 42.25);
  assert.equal(typeof replaced.body.assignment.totalMarks, 'number');

  await database.query(
    'UPDATE assignments SET rubric_locked_at = NOW() WHERE id = $1',
    [created.body.assignment.id],
  );
  const locked = await makeRequest(
    baseUrl,
    `/api/classrooms/${classroomId}/assignments/${created.body.assignment.id}`,
    {
      method: 'PATCH',
      body: { rubric: [{ name: 'Forbidden', maxMark: 100 }] },
    },
  );
  assert.equal(locked.response.status, 409);
  assert.equal(locked.body.error.code, 'RUBRIC_LOCKED');

  const lockedDetailEdit = await makeRequest(
    baseUrl,
    `/api/classrooms/${classroomId}/assignments/${created.body.assignment.id}`,
    { method: 'PATCH', body: { title: 'Locked assignment title' } },
  );
  assert.equal(lockedDetailEdit.response.status, 200);
  assert.equal(lockedDetailEdit.body.assignment.title, 'Locked assignment title');
});
