const assert = require('node:assert/strict');
const { createHash, randomUUID } = require('node:crypto');
const fs = require('node:fs/promises');
const path = require('node:path');
const test = require('node:test');
const express = require('express');
const assignmentControllerFactory = require('../src/controllers/assignmentController');
const evaluationControllerFactory = require('../src/controllers/evaluationController');
const assignmentRepository = require('../src/repositories/assignmentRepository');
const classroomRepository = require('../src/repositories/classroomRepository');
const database = require('../src/config/database');
const resultsControllerFactory = require('../src/controllers/resultsController');
const evaluationRepository = require('../src/repositories/evaluationRepository');
const resultsRepository = require('../src/repositories/resultsRepository');
const submissionRepository = require('../src/repositories/submissionRepository');
const userRepository = require('../src/repositories/userRepository');
const createAssignmentRouter = require('../src/routes/assignmentRoutes');
const createEvaluationRouter = require('../src/routes/evaluationRoutes');
const createResultsRouter = require('../src/routes/resultsRoutes');
const { createAssignmentService } = require('../src/services/assignmentService');
const { createEvaluationService } = require('../src/services/evaluationService');
const { createResultsService } = require('../src/services/resultsService');
const errorHandler = require('../src/middleware/errorHandler');
const { createPdf } = require('../test-support/s05Fixtures');

const TRUSTED_ORIGIN = 'http://localhost:5173';
const CSRF_TOKEN = 'a'.repeat(64);
const MIGRATIONS = [
  '001_create_s01_tables.sql',
  '002_create_s02_classrooms.sql',
  '003_create_s03_assignments.sql',
  '004_create_s04_submissions.sql',
  '005_create_s05_evaluations.sql',
  '006_create_s06_final_results.sql',
  '007_create_s07_result_releases.sql',
];

function createApplication(ids) {
  const sessions = new Map([
    ['owner', { userId: ids.teacherId, role: 'Teacher' }],
    ['foreign-teacher', { userId: ids.foreignTeacherId, role: 'Teacher' }],
    ...ids.students.map((studentId, index) => [
      `student-${index}`,
      { userId: studentId, role: 'Student' },
    ]),
  ]);
  const app = express();
  app.use(express.json());
  app.use((req, _res, next) => {
    const session = sessions.get(req.get('x-test-session'));
    req.session = session ? { ...session, csrfToken: CSRF_TOKEN } : {};
    next();
  });

  const assignmentService = createAssignmentService(
    assignmentRepository,
    classroomRepository,
  );
  app.use(
    '/api/classrooms',
    createAssignmentRouter(
      assignmentControllerFactory(assignmentService),
      userRepository,
      [TRUSTED_ORIGIN, 'http://127.0.0.1:5173'],
    ),
  );
  const evaluationService = createEvaluationService(
    evaluationRepository,
    assignmentRepository,
    classroomRepository,
  );
  app.use(
    '/api/classrooms',
    createEvaluationRouter(
      evaluationControllerFactory(evaluationService),
      userRepository,
      [TRUSTED_ORIGIN, 'http://127.0.0.1:5173'],
    ),
  );
  const resultsService = createResultsService(
    resultsRepository,
    assignmentRepository,
    classroomRepository,
  );
  app.use(
    '/api/classrooms',
    createResultsRouter(
      resultsControllerFactory(resultsService),
      userRepository,
      [TRUSTED_ORIGIN, 'http://127.0.0.1:5173'],
    ),
  );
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

async function request(baseUrl, pathName, {
  method = 'GET',
  session = 'owner',
  origin = TRUSTED_ORIGIN,
  csrf = CSRF_TOKEN,
  body,
} = {}) {
  const headers = {};
  if (session !== null) {
    headers['X-Test-Session'] = session;
  }
  if (origin !== null) {
    headers.Origin = origin;
  }
  if (csrf !== null) {
    headers['X-CSRF-Token'] = csrf;
  }
  if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }

  const response = await fetch(`${baseUrl}${pathName}`, {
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

async function createFixture(t, studentCount = 4) {
  const suffix = randomUUID().replace(/-/g, '');
  const ids = {
    teacherId: null,
    foreignTeacherId: null,
    studentIds: [],
    students: [],
    classroomId: null,
    assignmentId: null,
    rubric: [],
  };
  let server;

  t.after(async () => {
    if (server) {
      await new Promise((resolve, reject) => {
        server.close((error) => (error ? reject(error) : resolve()));
      });
    }
    if (ids.assignmentId) {
      await database.query('DELETE FROM final_results WHERE assignment_id = $1', [ids.assignmentId]);
      await database.query(
        `DELETE FROM evaluation_criteria
         WHERE evaluation_id IN (SELECT id FROM evaluations WHERE assignment_id = $1)`,
        [ids.assignmentId],
      );
      await database.query('DELETE FROM evaluations WHERE assignment_id = $1', [ids.assignmentId]);
      await database.query('DELETE FROM evaluation_jobs WHERE assignment_id = $1', [ids.assignmentId]);
      await database.query('DELETE FROM submissions WHERE assignment_id = $1', [ids.assignmentId]);
      await database.query('DELETE FROM assignments WHERE id = $1', [ids.assignmentId]);
    }
    if (ids.classroomId) {
      await database.query('DELETE FROM classroom_memberships WHERE classroom_id = $1', [ids.classroomId]);
      await database.query('DELETE FROM classrooms WHERE id = $1', [ids.classroomId]);
    }
    for (const id of [ids.teacherId, ids.foreignTeacherId, ...ids.studentIds]) {
      if (id) {
        await database.query('DELETE FROM users WHERE id = $1', [id]);
      }
    }
  });

  for (const migrationName of MIGRATIONS) {
    await database.query(await fs.readFile(
      path.join(__dirname, '..', 'migrations', migrationName),
      'utf8',
    ));
  }

  const teacher = await database.query(
    `INSERT INTO users (email, password_hash, role)
     VALUES ($1, 'test-hash', 'Teacher') RETURNING id`,
    [`s06-api-teacher-${suffix}@example.test`],
  );
  ids.teacherId = String(teacher.rows[0].id);
  const foreignTeacher = await database.query(
    `INSERT INTO users (email, password_hash, role)
     VALUES ($1, 'test-hash', 'Teacher') RETURNING id`,
    [`s06-api-foreign-${suffix}@example.test`],
  );
  ids.foreignTeacherId = String(foreignTeacher.rows[0].id);
  for (let index = 0; index < studentCount; index += 1) {
    const student = await database.query(
      `INSERT INTO users (email, password_hash, role)
       VALUES ($1, 'test-hash', 'Student') RETURNING id`,
      [`s06-api-student-${index}-${suffix}@example.test`],
    );
    ids.studentIds.push(String(student.rows[0].id));
  }
  ids.students = [...ids.studentIds];

  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const joinCode = [...suffix.slice(0, 10)]
    .map((character) => alphabet[parseInt(character, 16) % alphabet.length])
    .join('');
  const classroom = await database.query(
    `INSERT INTO classrooms (teacher_id, name, join_code)
     VALUES ($1, $2, $3) RETURNING id`,
    [ids.teacherId, `S06 API ${suffix.slice(0, 10)}`, joinCode],
  );
  ids.classroomId = String(classroom.rows[0].id);
  for (const studentId of ids.studentIds) {
    await database.query(
      `INSERT INTO classroom_memberships (classroom_id, student_id)
       VALUES ($1, $2)`,
      [ids.classroomId, studentId],
    );
  }
  const assignment = await database.query(
    `INSERT INTO assignments (classroom_id, title, description, deadline)
     VALUES ($1, $2, 'Synthetic S06 API assignment', NOW() + INTERVAL '1 hour')
     RETURNING id`,
    [ids.classroomId, `S06 API ${suffix.slice(0, 10)}`],
  );
  ids.assignmentId = String(assignment.rows[0].id);
  const rubric = await database.query(
    `INSERT INTO rubric_criteria (assignment_id, name, description, max_mark, position)
     VALUES ($1, 'Accuracy', 'Correct answer', 5.00, 1),
            ($1, 'Reasoning', 'Clear reasoning', 4.00, 2)
     RETURNING id, name, description, max_mark AS "maxMark", position`,
    [ids.assignmentId],
  );
  ids.rubric = rubric.rows.map((criterion) => ({
    id: String(criterion.id),
    name: criterion.name,
    description: criterion.description,
    maxMark: String(criterion.maxMark),
    position: Number(criterion.position),
  }));

  const createSubmission = async (studentId, label) => {
    const buffer = createPdf(label);
    const result = await submissionRepository.createAcceptedWithTransaction({
      classroomId: ids.classroomId,
      assignmentId: ids.assignmentId,
      studentId,
      originalFilename: 'answer.pdf',
      mimeType: 'application/pdf',
      fileSizeBytes: buffer.length,
      sha256: createHash('sha256').update(buffer).digest('hex'),
      storageKey: `${randomUUID()}.pdf`,
      writeFile: async () => {},
      removeFile: async () => {},
    });
    assert.equal(result.type, 'CREATED');
    return String(result.submission.id);
  };

  const createReadyEvaluation = async (submissionId) => {
    const job = await database.query(
      `UPDATE evaluation_jobs
       SET status = 'ready_for_review',
           locked_until = NULL,
           lease_token = NULL,
           completed_at = NOW(),
           updated_at = NOW()
       WHERE submission_id = $1
       RETURNING id`,
      [submissionId],
    );
    assert.equal(job.rowCount, 1);
    const evaluation = await database.query(
      `INSERT INTO evaluations (
         job_id, submission_id, assignment_id, total_suggested_marks, provider, model
       )
       VALUES ($1, $2, $3, 7.25, 'mock', 's06-api-test')
       RETURNING id`,
      [job.rows[0].id, submissionId, ids.assignmentId],
    );
    for (let index = 0; index < ids.rubric.length; index += 1) {
      await database.query(
        `INSERT INTO evaluation_criteria (
           evaluation_id, rubric_criterion_id, criterion_name,
           criterion_description, max_mark, suggested_mark, explanation, position
         )
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
        [
          evaluation.rows[0].id,
          ids.rubric[index].id,
          ids.rubric[index].name,
          ids.rubric[index].description,
          ids.rubric[index].maxMark,
          index === 0 ? '4.25' : '3.00',
          `Synthetic explanation ${index + 1}`,
          index + 1,
        ],
      );
    }
  };

  const setAttention = async (submissionId) => {
    await database.query(
      `UPDATE evaluation_jobs
       SET status = 'needs_attention',
           last_error_code = 'TEST_FAILURE',
           last_error_message = 'Synthetic test failure.',
           completed_at = NOW(),
           updated_at = NOW()
       WHERE submission_id = $1`,
      [submissionId],
    );
  };

  const app = createApplication(ids);
  const started = await startServer(app);
  server = started.server;
  const apiPath = `/api/classrooms/${ids.classroomId}/assignments/${ids.assignmentId}`;

  return {
    ...started,
    apiPath,
    createReadyEvaluation,
    createSubmission,
    ids,
    setAttention,
  };
}

function marksFor(rubric, first, second) {
  return [
    { rubricCriterionId: rubric[0].id, finalMark: first },
    { rubricCriterionId: rubric[1].id, finalMark: second },
  ];
}

function toHundredths(value) {
  const [whole, fraction = ''] = String(value).split('.');
  return (BigInt(whole) * 100n) + BigInt(fraction.padEnd(2, '0'));
}

test('S06 evaluation API enforces access, saves reviews and reports roster completion', {
  skip: !process.env.DATABASE_URL,
}, async (t) => {
  const fixture = await createFixture(t);
  const { apiPath, baseUrl, createReadyEvaluation, createSubmission, ids, setAttention } = fixture;
  const rosterPath = `${apiPath}/evaluations`;

  const emptyRoster = await request(baseUrl, rosterPath);
  assert.equal(emptyRoster.response.status, 200);
  assert.equal(emptyRoster.body.allSubmittedReviewed, false);
  assert.ok(emptyRoster.body.students.every((student) => (
    student.status === 'no_submission' && student.reviewed === false
  )));

  const readySubmissionId = await createSubmission(ids.studentIds[0], 'Ready review');
  const attentionSubmissionId = await createSubmission(ids.studentIds[1], 'Manual review');
  const queuedSubmissionId = await createSubmission(ids.studentIds[2], 'Queued review');
  await database.query(
    `UPDATE submissions SET submitted_at = NOW() - INTERVAL '2 minutes'
     WHERE id IN ($1, $2, $3)`,
    [readySubmissionId, attentionSubmissionId, queuedSubmissionId],
  );
  await createReadyEvaluation(readySubmissionId);
  await setAttention(attentionSubmissionId);

  const reviewPath = `${rosterPath}/${readySubmissionId}/review`;
  const unauthenticated = await request(baseUrl, reviewPath, { session: null });
  assert.equal(unauthenticated.response.status, 401);

  const studentReview = await request(baseUrl, reviewPath, { session: 'student-0' });
  assert.equal(studentReview.response.status, 403);
  assert.doesNotMatch(JSON.stringify(studentReview.body), /suggestions|explanation|finalMark|totalFinalMarks/i);
  const studentRoster = await request(baseUrl, rosterPath, { session: 'student-0' });
  assert.equal(studentRoster.response.status, 403);

  const foreignReview = await request(baseUrl, reviewPath, { session: 'foreign-teacher' });
  assert.equal(foreignReview.response.status, 404);
  const foreignRoster = await request(baseUrl, rosterPath, { session: 'foreign-teacher' });
  assert.equal(foreignRoster.response.status, 404);

  const ownerRoster = await request(baseUrl, rosterPath);
  assert.equal(ownerRoster.response.status, 200);
  assert.equal(ownerRoster.body.allSubmittedReviewed, false);
  for (const student of ownerRoster.body.students) {
    assert.equal(student.reviewed, false);
    assert.equal(Object.prototype.hasOwnProperty.call(student, 'suggestions'), false);
    assert.equal(Object.prototype.hasOwnProperty.call(student, 'explanation'), false);
    assert.equal(Object.prototype.hasOwnProperty.call(student, 'finalMarks'), false);
  }
  assert.equal(
    ownerRoster.body.students.find((student) => student.submissionId === queuedSubmissionId).status,
    'queued',
  );

  const readyReview = await request(baseUrl, reviewPath);
  assert.equal(readyReview.response.status, 200);
  assert.equal(readyReview.body.review.status, 'ready_for_review');
  assert.equal(readyReview.body.review.suggestions.length, 2);
  assert.equal(readyReview.body.review.suggestions[0].suggestedMark, '4.25');
  assert.equal(readyReview.body.review.suggestions[0].explanation, 'Synthetic explanation 1');
  assert.deepEqual(readyReview.body.review.finalCriteria, []);
  assert.equal(readyReview.body.review.reviewed, false);

  const authorizationCases = [
    { session: 'student-0', status: 403, code: 'FORBIDDEN', assertNoResult: true },
    {
      session: 'foreign-teacher',
      status: 404,
      code: 'CLASSROOM_NOT_FOUND',
      assertNoResult: true,
    },
    { session: null, status: 401, code: 'UNAUTHENTICATED', assertNoResult: false },
  ];
  for (const authorizationCase of authorizationCases) {
    for (const writeCase of [
      {
        method: 'PATCH',
        path: reviewPath,
        body: { criteria: marksFor(ids.rubric, '4.50', '3') },
      },
      {
        method: 'POST',
        path: `${reviewPath}/complete`,
      },
    ]) {
      const denied = await request(baseUrl, writeCase.path, {
        ...writeCase,
        session: authorizationCase.session,
      });
      assert.equal(denied.response.status, authorizationCase.status);
      assert.equal(denied.body.error.code, authorizationCase.code);
      if (authorizationCase.assertNoResult) {
        const finalResultCount = await database.query(
          'SELECT COUNT(*)::INTEGER AS count FROM final_results WHERE submission_id = $1',
          [readySubmissionId],
        );
        assert.equal(finalResultCount.rows[0].count, 0);
      }
    }
  }

  const writeCases = [
    {
      method: 'PATCH',
      path: reviewPath,
      body: { criteria: marksFor(ids.rubric, '4.50', '3') },
    },
    {
      method: 'POST',
      path: `${reviewPath}/complete`,
    },
  ];
  for (const writeCase of writeCases) {
    const untrustedOrigin = await request(baseUrl, writeCase.path, {
      ...writeCase,
      origin: 'https://untrusted.example',
    });
    assert.equal(untrustedOrigin.response.status, 403);
    assert.equal(untrustedOrigin.body.error.code, 'INVALID_ORIGIN');

    const missingCsrf = await request(baseUrl, writeCase.path, {
      ...writeCase,
      csrf: null,
    });
    assert.equal(missingCsrf.response.status, 403);
    assert.equal(missingCsrf.body.error.code, 'INVALID_CSRF_TOKEN');

    const invalidCsrf = await request(baseUrl, writeCase.path, {
      ...writeCase,
      csrf: 'b'.repeat(64),
    });
    assert.equal(invalidCsrf.response.status, 403);
    assert.equal(invalidCsrf.body.error.code, 'INVALID_CSRF_TOKEN');
  }

  const incomplete = await request(baseUrl, `${reviewPath}/complete`, { method: 'POST' });
  assert.equal(incomplete.response.status, 409);
  assert.equal(incomplete.body.error.code, 'REVIEW_INCOMPLETE');

  for (const [criteria, expectedCode] of [
    [marksFor(ids.rubric, '5.01', '3'), 'INVALID_FINAL_MARK'],
    [marksFor(ids.rubric, '1e2', '3'), 'INVALID_FINAL_MARK'],
    [marksFor(ids.rubric, 4.5, '3'), 'INVALID_FINAL_MARK'],
    [[{ rubricCriterionId: ids.rubric[0].id, finalMark: '4' }], 'INVALID_REVIEW_CRITERIA'],
    [
      [
        { rubricCriterionId: ids.rubric[0].id, finalMark: '4' },
        { rubricCriterionId: '9223372036854775807', finalMark: '3' },
      ],
      'INVALID_REVIEW_CRITERIA',
    ],
  ]) {
    const invalid = await request(baseUrl, reviewPath, {
      method: 'PATCH',
      body: { criteria },
    });
    assert.equal(invalid.response.status, 400);
    assert.equal(invalid.body.error.code, expectedCode);
  }

  const saved = await request(baseUrl, reviewPath, {
    method: 'PATCH',
    body: { criteria: marksFor(ids.rubric, '4.50', '3') },
  });
  assert.equal(saved.response.status, 200);
  assert.equal(saved.body.review.reviewed, false);
  assert.equal(saved.body.review.totalFinalMarks, '7.50');

  const completed = await request(baseUrl, `${reviewPath}/complete`, { method: 'POST' });
  assert.equal(completed.response.status, 200);
  assert.equal(completed.body.review.reviewed, true);

  const attentionPath = `${rosterPath}/${attentionSubmissionId}/review`;
  const attentionReview = await request(baseUrl, attentionPath);
  assert.equal(attentionReview.response.status, 200);
  assert.equal(attentionReview.body.review.status, 'needs_attention');
  assert.deepEqual(attentionReview.body.review.suggestions, []);
  const attentionSave = await request(baseUrl, attentionPath, {
    method: 'PATCH',
    body: { criteria: marksFor(ids.rubric, '5', '2.75') },
  });
  assert.equal(attentionSave.response.status, 200);
  assert.equal(attentionSave.body.review.totalFinalMarks, '7.75');
  const attentionComplete = await request(baseUrl, `${attentionPath}/complete`, { method: 'POST' });
  assert.equal(attentionComplete.response.status, 200);
  assert.equal(attentionComplete.body.review.reviewed, true);

  const assignmentPath = `/api/classrooms/${ids.classroomId}/assignments/${ids.assignmentId}`;
  const studentAssignment = await request(baseUrl, assignmentPath, { session: 'student-0' });
  assert.equal(studentAssignment.response.status, 200);
  assert.doesNotMatch(
    JSON.stringify(studentAssignment.body),
    /suggestedMark|explanation|finalMark|totalFinalMarks/i,
  );

  let updatedRoster = await request(baseUrl, rosterPath);
  assert.equal(updatedRoster.body.allSubmittedReviewed, false, 'queued submission blocks all-reviewed');
  assert.equal(
    updatedRoster.body.students.find((student) => student.submissionId === queuedSubmissionId).reviewed,
    false,
  );

  const queuedJob = await database.query(
    'SELECT id FROM evaluation_jobs WHERE submission_id = $1',
    [queuedSubmissionId],
  );
  await database.query(
    `UPDATE evaluation_jobs
     SET status = 'processing',
         attempt_count = 1,
         locked_until = NOW() + INTERVAL '5 minutes',
         lease_token = $2,
         updated_at = NOW()
     WHERE id = $1`,
    [queuedJob.rows[0].id, randomUUID()],
  );
  updatedRoster = await request(baseUrl, rosterPath);
  assert.equal(updatedRoster.body.allSubmittedReviewed, false, 'processing submission blocks all-reviewed');

  await createReadyEvaluation(queuedSubmissionId);
  updatedRoster = await request(baseUrl, rosterPath);
  assert.equal(updatedRoster.body.allSubmittedReviewed, false, 'pending review blocks all-reviewed');
  const queuedPath = `${rosterPath}/${queuedSubmissionId}/review`;
  const queuedSave = await request(baseUrl, queuedPath, {
    method: 'PATCH',
    body: { criteria: marksFor(ids.rubric, '4', '3') },
  });
  assert.equal(queuedSave.response.status, 200);
  const queuedComplete = await request(baseUrl, `${queuedPath}/complete`, { method: 'POST' });
  assert.equal(queuedComplete.response.status, 200);

  const allReviewed = await request(baseUrl, rosterPath);
  assert.equal(allReviewed.body.allSubmittedReviewed, true);
  assert.equal(
    allReviewed.body.students.find((student) => student.submissionId === attentionSubmissionId).reviewed,
    true,
    'manually graded needs_attention submission counts as reviewed',
  );
  assert.equal(
    allReviewed.body.students.find((student) => student.status === 'no_submission').reviewed,
    false,
    'students with no submission are ignored by the aggregate',
  );

  const newerSubmissionId = await createSubmission(ids.studentIds[0], 'Resubmitted answer');
  const staleSave = await request(baseUrl, reviewPath, {
    method: 'PATCH',
    body: { criteria: marksFor(ids.rubric, '4.50', '3') },
  });
  assert.equal(staleSave.response.status, 409);
  assert.equal(staleSave.body.error.code, 'SUBMISSION_SUPERSEDED');
  const staleComplete = await request(baseUrl, `${reviewPath}/complete`, { method: 'POST' });
  assert.equal(staleComplete.response.status, 409);
  assert.equal(staleComplete.body.error.code, 'SUBMISSION_SUPERSEDED');
  assert.notEqual(newerSubmissionId, readySubmissionId);
});

test('simultaneous API saves are atomic and leave one exact final result', {
  skip: !process.env.DATABASE_URL,
}, async (t) => {
  const fixture = await createFixture(t, 1);
  const { apiPath, baseUrl, createReadyEvaluation, createSubmission, ids } = fixture;
  const submissionId = await createSubmission(ids.studentIds[0], 'Concurrent saves');
  await database.query(
    `UPDATE submissions SET submitted_at = NOW() - INTERVAL '1 minute' WHERE id = $1`,
    [submissionId],
  );
  await createReadyEvaluation(submissionId);
  const reviewPath = `${apiPath}/evaluations/${submissionId}/review`;
  const payloads = [
    marksFor(ids.rubric, '4.50', '3.25'),
    marksFor(ids.rubric, '2.00', '1.75'),
  ];

  const responses = await Promise.all(payloads.map((criteria) => request(baseUrl, reviewPath, {
    method: 'PATCH',
    body: { criteria },
  })));
  assert.deepEqual(responses.map((result) => result.response.status), [200, 200]);

  const result = await database.query(
    `SELECT fr.total_final_marks AS total, frc.final_mark AS "finalMark"
     FROM final_results fr
     JOIN final_result_criteria frc USING (submission_id)
     WHERE fr.submission_id = $1
     ORDER BY frc.position`,
    [submissionId],
  );
  const count = await database.query(
    'SELECT COUNT(*)::INTEGER AS count FROM final_results WHERE submission_id = $1',
    [submissionId],
  );
  assert.equal(count.rows[0].count, 1);
  assert.equal(result.rows.length, ids.rubric.length);

  const actualMarks = result.rows.map((row) => String(row.finalMark));
  const expectedMarks = [
    ['4.50', '3.25'],
    ['2.00', '1.75'],
  ];
  assert.ok(
    expectedMarks.some((expected) => (
      expected.every((mark, index) => mark === actualMarks[index])
    )),
    `saved marks must match one complete payload, got ${actualMarks.join(', ')}`,
  );
  const expectedTotal = actualMarks.reduce((sum, mark) => sum + toHundredths(mark), 0n);
  assert.equal(toHundredths(result.rows[0].total), expectedTotal);
});

test('a save racing a resubmission cannot complete a stale review', {
  skip: !process.env.DATABASE_URL,
}, async (t) => {
  const fixture = await createFixture(t, 1);
  const { apiPath, baseUrl, createReadyEvaluation, createSubmission, ids } = fixture;
  const staleSubmissionId = await createSubmission(ids.studentIds[0], 'Submission before race');
  await database.query(
    `UPDATE submissions SET submitted_at = NOW() - INTERVAL '1 minute' WHERE id = $1`,
    [staleSubmissionId],
  );
  await createReadyEvaluation(staleSubmissionId);
  const reviewPath = `${apiPath}/evaluations/${staleSubmissionId}/review`;

  const savePromise = request(baseUrl, reviewPath, {
    method: 'PATCH',
    body: { criteria: marksFor(ids.rubric, '4.50', '3') },
  });
  const resubmissionPromise = createSubmission(ids.studentIds[0], 'Submission during race');
  const [saveResult, resubmissionId] = await Promise.all([savePromise, resubmissionPromise]);

  assert.notEqual(resubmissionId, staleSubmissionId);
  if (saveResult.response.status === 409) {
    assert.equal(saveResult.body.error.code, 'SUBMISSION_SUPERSEDED');
  } else {
    assert.equal(saveResult.response.status, 200);
  }

  const staleResult = await database.query(
    `SELECT fr.reviewed
     FROM final_results fr
     WHERE fr.submission_id = $1`,
    [staleSubmissionId],
  );
  assert.ok(staleResult.rowCount <= 1);
  if (staleResult.rowCount === 1) {
    assert.equal(staleResult.rows[0].reviewed, false);
  }
  const roster = await request(baseUrl, `${apiPath}/evaluations`);
  assert.equal(roster.response.status, 200);
  assert.equal(roster.body.students[0].submissionId, resubmissionId);
});

test('S07 releases complete results once and exposes only final marks to students', {
  skip: !process.env.DATABASE_URL,
}, async (t) => {
  const fixture = await createFixture(t, 3);
  const {
    apiPath,
    baseUrl,
    createReadyEvaluation,
    createSubmission,
    ids,
    setAttention,
  } = fixture;
  const statusPath = `${apiPath}/results`;
  const releasePath = `${statusPath}/release`;
  const studentResultPath = `${statusPath}/me`;
  const noSubmissionStatus = await request(baseUrl, statusPath);
  assert.equal(noSubmissionStatus.body.noSubmissions, true);
  const noSubmissionRelease = await request(baseUrl, releasePath, { method: 'POST' });
  assert.equal(noSubmissionRelease.response.status, 409);
  assert.equal(noSubmissionRelease.body.error.code, 'NO_SUBMISSIONS');

  const firstSubmissionId = await createSubmission(ids.studentIds[0], 'S07 final result');
  const manualSubmissionId = await createSubmission(ids.studentIds[1], 'S07 manual result');
  await database.query(
    `UPDATE submissions
     SET submitted_at = NOW() - INTERVAL '2 minutes'
     WHERE id IN ($1, $2)`,
    [firstSubmissionId, manualSubmissionId],
  );
  await createReadyEvaluation(firstSubmissionId);
  await setAttention(manualSubmissionId);
  await database.query(
    'DELETE FROM classroom_memberships WHERE classroom_id = $1 AND student_id = $2',
    [ids.classroomId, ids.studentIds[1]],
  );

  const emptyStatus = await request(baseUrl, statusPath);
  assert.equal(emptyStatus.response.status, 200);
  assert.equal(emptyStatus.body.noSubmissions, false);
  assert.equal(emptyStatus.body.deadlinePassed, false);
  const beforeDeadline = await request(baseUrl, releasePath, { method: 'POST' });
  assert.equal(beforeDeadline.response.status, 409);
  assert.equal(beforeDeadline.body.error.code, 'DEADLINE_NOT_PASSED');

  const hiddenResult = await request(baseUrl, studentResultPath, { session: 'student-0' });
  assert.equal(hiddenResult.response.status, 200);
  assert.deepEqual(hiddenResult.body, { released: false });
  await database.query(
    `UPDATE assignments SET deadline = NOW() - INTERVAL '1 minute' WHERE id = $1`,
    [ids.assignmentId],
  );
  await database.query(
    'UPDATE assignments SET rubric_locked_at = NULL WHERE id = $1',
    [ids.assignmentId],
  );
  const unlockedRubric = await request(baseUrl, releasePath, { method: 'POST' });
  assert.equal(unlockedRubric.response.status, 409);
  assert.equal(unlockedRubric.body.error.code, 'RUBRIC_NOT_LOCKED');
  await database.query(
    'UPDATE assignments SET rubric_locked_at = NOW() WHERE id = $1',
    [ids.assignmentId],
  );
  const incomplete = await request(baseUrl, releasePath, { method: 'POST' });
  assert.equal(incomplete.response.status, 409);
  assert.equal(incomplete.body.error.code, 'REVIEWS_INCOMPLETE');
  const roster = await request(baseUrl, `${apiPath}/evaluations`);
  assert.equal(roster.response.status, 200);
  assert.ok(
    roster.body.students.some((student) => student.submissionId === manualSubmissionId),
    'submitted students remain reviewable if their classroom membership was removed',
  );

  const firstReviewPath = `${apiPath}/evaluations/${firstSubmissionId}/review`;
  const manualReviewPath = `${apiPath}/evaluations/${manualSubmissionId}/review`;
  const firstSave = await request(baseUrl, firstReviewPath, {
    method: 'PATCH',
    body: { criteria: marksFor(ids.rubric, '4.50', '3') },
  });
  assert.equal(firstSave.response.status, 200);
  await request(baseUrl, `${firstReviewPath}/complete`, { method: 'POST' });
  const partial = await request(baseUrl, releasePath, { method: 'POST' });
  assert.equal(partial.response.status, 409);
  assert.equal(partial.body.error.code, 'REVIEWS_INCOMPLETE');
  const preReleaseEdit = await request(baseUrl, firstReviewPath, {
    method: 'PATCH',
    body: { criteria: marksFor(ids.rubric, '4.25', '3') },
  });
  assert.equal(preReleaseEdit.response.status, 200);
  const editBlockedRelease = await request(baseUrl, releasePath, { method: 'POST' });
  assert.equal(editBlockedRelease.response.status, 409);
  assert.equal(editBlockedRelease.body.error.code, 'REVIEWS_INCOMPLETE');
  const firstReviewCompleteAgain = await request(
    baseUrl,
    `${firstReviewPath}/complete`,
    { method: 'POST' },
  );
  assert.equal(firstReviewCompleteAgain.response.status, 200);

  const manualSave = await request(baseUrl, manualReviewPath, {
    method: 'PATCH',
    body: { criteria: marksFor(ids.rubric, '5', '2.75') },
  });
  assert.equal(manualSave.response.status, 200);
  const manualComplete = await request(baseUrl, `${manualReviewPath}/complete`, { method: 'POST' });
  assert.equal(manualComplete.response.status, 200);

  const readyStatus = await request(baseUrl, statusPath);
  assert.equal(readyStatus.body.allSubmittedReviewed, true);
  assert.equal(readyStatus.body.submittedCount, 2);
  assert.equal(readyStatus.body.reviewedCount, 2);

  const untrustedOrigin = await request(baseUrl, releasePath, {
    method: 'POST',
    origin: 'https://untrusted.example',
  });
  assert.equal(untrustedOrigin.response.status, 403);
  const missingCsrf = await request(baseUrl, releasePath, {
    method: 'POST',
    csrf: null,
  });
  assert.equal(missingCsrf.response.status, 403);
  const studentRelease = await request(baseUrl, releasePath, {
    method: 'POST',
    session: 'student-0',
  });
  assert.equal(studentRelease.response.status, 403);
  const foreignStatus = await request(baseUrl, statusPath, {
    session: 'foreign-teacher',
  });
  assert.equal(foreignStatus.response.status, 404);
  const studentStatus = await request(baseUrl, statusPath, {
    session: 'student-0',
  });
  assert.equal(studentStatus.response.status, 403);

  const releases = await Promise.all([
    request(baseUrl, releasePath, { method: 'POST' }),
    request(baseUrl, releasePath, { method: 'POST' }),
  ]);
  assert.deepEqual(releases.map((result) => result.response.status), [200, 200]);
  assert.ok(releases.every((result) => result.body.released));
  const releaseCount = await database.query(
    `SELECT COUNT(*)::INTEGER AS count
     FROM assignment_result_releases
     WHERE assignment_id = $1`,
    [ids.assignmentId],
  );
  assert.equal(releaseCount.rows[0].count, 1);

  const studentResults = await request(baseUrl, studentResultPath, { session: 'student-0' });
  assert.equal(studentResults.response.status, 200);
  assert.equal(studentResults.body.released, true);
  assert.equal(studentResults.body.result.totalFinalMarks, '7.25');
  assert.equal(studentResults.body.result.totalMaxMarks, '9.00');
  assert.equal(studentResults.body.result.criteria.length, 2);
  assert.doesNotMatch(
    JSON.stringify(studentResults.body),
    /suggestedMark|explanation|reviewed|errorCode/i,
  );

  const noSubmissionResult = await request(baseUrl, studentResultPath, { session: 'student-2' });
  assert.equal(noSubmissionResult.response.status, 200);
  assert.equal(noSubmissionResult.body.result.submissionStatus, 'no_submission');
  assert.equal(noSubmissionResult.body.result.totalFinalMarks, '0.00');

  const postReleaseEdit = await request(baseUrl, firstReviewPath, {
    method: 'PATCH',
    body: { criteria: marksFor(ids.rubric, '4.25', '2') },
  });
  assert.equal(postReleaseEdit.response.status, 200);
  const updatedStudentResult = await request(baseUrl, studentResultPath, { session: 'student-0' });
  assert.equal(updatedStudentResult.body.result.totalFinalMarks, '6.25');
  const stillReleased = await request(baseUrl, statusPath);
  assert.equal(stillReleased.body.released, true);
  const repeatRelease = await request(baseUrl, releasePath, { method: 'POST' });
  assert.equal(repeatRelease.response.status, 200);
  assert.equal(repeatRelease.body.released, true);

  const unauthenticated = await request(baseUrl, studentResultPath, { session: null });
  assert.equal(unauthenticated.response.status, 401);
  const teacherStudentResult = await request(baseUrl, studentResultPath);
  assert.equal(teacherStudentResult.response.status, 403);
});
