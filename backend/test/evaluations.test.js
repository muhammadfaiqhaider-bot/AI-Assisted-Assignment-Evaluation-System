const assert = require('node:assert/strict');
const { createHash, randomUUID } = require('node:crypto');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const express = require('express');
const {
  DocumentExtractionError,
  createDocumentExtractor,
  extractDocumentText,
} = require('../src/services/documentExtractionService');
const EvaluationError = require('../src/services/ai/evaluationError');
const { createGeminiAdapter } = require('../src/services/ai/geminiAdapter');
const { validateEvaluationOutput } = require('../src/services/ai/outputValidator');
const { createEvaluationService } = require('../src/services/evaluationService');
const { createEvaluationWorker } = require('../src/workers/evaluationWorker');
const createEvaluationController = require('../src/controllers/evaluationController');
const createEvaluationRouter = require('../src/routes/evaluationRoutes');
const errorHandler = require('../src/middleware/errorHandler');
const evaluationRepository = require('../src/repositories/evaluationRepository');
const submissionRepository = require('../src/repositories/submissionRepository');
const database = require('../src/config/database');
const { createDocx, createPdf } = require('../test-support/s05Fixtures');

const rubric = [
  { id: '11', name: 'Accuracy', description: 'Correctness of the answer.', maxMark: 5, position: 1 },
  { id: '12', name: 'Reasoning', description: 'Quality of reasoning.', maxMark: 4, position: 2 },
];

function responseFor(criteria = rubric) {
  return {
    criteria: criteria.map((criterion, index) => ({
      criterionId: String(criterion.id),
      suggestedMark: index === 0 ? 4.25 : 3,
      explanation: `Evidence for ${criterion.name}.`,
    })),
  };
}

function expectInvalidOutput(output, criteria = rubric) {
  assert.throws(
    () => validateEvaluationOutput(output, criteria),
    (error) => error instanceof EvaluationError && error.code === 'AI_INVALID_OUTPUT',
  );
}

async function createWorkerHarness(t, options = {}) {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 's05-evaluation-'));
  t.after(() => fs.rm(root, { recursive: true, force: true }));

  const buffer = options.buffer || Buffer.from('synthetic submission');
  const storageKey = 'submission.pdf';
  await fs.writeFile(path.join(root, storageKey), buffer, { mode: 0o600 });
  const context = {
    submissionId: '51',
    assignmentId: '62',
    studentId: '73',
    originalFilename: 'answer.pdf',
    mimeType: 'application/pdf',
    fileSizeBytes: buffer.length,
    sha256: createHash('sha256').update(buffer).digest('hex'),
    storageKey,
    criteria: rubric,
  };
  const state = {
    status: options.initialStatus || 'queued',
    attemptCount: options.initialAttemptCount || 0,
    lockedUntil: options.lockedUntil || 0,
    leaseToken: null,
    current: true,
    evaluation: null,
    failures: [],
  };
  const repository = {
    async claimNext() {
      if (state.status === 'processing' && state.lockedUntil > Date.now()) {
        return null;
      }
      if (!['queued', 'processing'].includes(state.status)) {
        return null;
      }
      state.status = 'processing';
      state.attemptCount += 1;
      state.lockedUntil = Date.now() + 300000;
      state.leaseToken = randomUUID();
      return {
        jobId: '91',
        submissionId: context.submissionId,
        assignmentId: context.assignmentId,
        studentId: context.studentId,
        attemptCount: state.attemptCount,
        leaseToken: state.leaseToken,
      };
    },
    async getContext() {
      return context;
    },
    async complete(job, _context, evaluation) {
      if (!state.current || state.status !== 'processing' || state.leaseToken !== job.leaseToken) {
        state.status = 'superseded';
        return false;
      }
      state.status = 'ready_for_review';
      state.evaluation = evaluation;
      return true;
    },
    async fail(job, failure) {
      if (state.status !== 'processing' || state.leaseToken !== job.leaseToken) {
        return null;
      }
      state.failures.push(failure);
      state.status = failure.retryable && state.attemptCount < failure.maxAttempts
        ? 'queued'
        : 'needs_attention';
      return state.status;
    },
  };
  const worker = createEvaluationWorker({
    repository,
    aiAdapter: options.aiAdapter || { evaluate: async () => responseFor() },
    initializeStorage: async () => ({ root }),
    extractDocumentText: options.extractDocumentText || (async () => 'Extracted synthetic answer'),
    logger: { warn() {}, error() {} },
  });
  return { context, repository, root, state, worker };
}

test('extracts text locally from PDF and DOCX and dispatches DOC files to the DOC parser', async () => {
  const pdfText = await extractDocumentText({
    buffer: createPdf('Local PDF extraction works'),
    mimeType: 'application/pdf',
    originalFilename: 'answer.pdf',
  });
  assert.match(pdfText, /Local PDF extraction works/);

  const docxText = await extractDocumentText({
    buffer: createDocx('Local DOCX extraction works'),
    mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    originalFilename: 'answer.docx',
  });
  assert.match(docxText, /Local DOCX extraction works/);

  const extractDoc = createDocumentExtractor({
    extractDoc: async () => 'Local DOC extraction works',
  });
  const docText = await extractDoc({
    buffer: Buffer.from('legacy document fixture'),
    mimeType: 'application/msword',
    originalFilename: 'answer.doc',
  });
  assert.equal(docText, 'Local DOC extraction works');
});

test('rejects unreadable, unsupported, empty and oversized extracted document content', async () => {
  await assert.rejects(
    extractDocumentText({
      buffer: Buffer.from('not a PDF'),
      mimeType: 'application/pdf',
      originalFilename: 'answer.pdf',
    }),
    (error) => error instanceof DocumentExtractionError && error.code === 'DOCUMENT_UNREADABLE',
  );

  await assert.rejects(
    extractDocumentText({
      buffer: Buffer.from('image-only input'),
      mimeType: 'application/msword',
      originalFilename: 'answer.doc',
    }),
    (error) => error instanceof DocumentExtractionError && error.code === 'DOCUMENT_UNREADABLE',
  );

  const emptyParser = createDocumentExtractor({ extractPdf: async () => ' \n ' });
  await assert.rejects(
    emptyParser({
      buffer: Buffer.from('fixture'),
      mimeType: 'application/pdf',
      originalFilename: 'answer.pdf',
    }),
    (error) => error.code === 'DOCUMENT_NO_TEXT',
  );

  const limitedParser = createDocumentExtractor({
    extractPdf: async () => '123456',
    maxTextLength: 5,
  });
  await assert.rejects(
    limitedParser({
      buffer: Buffer.from('fixture'),
      mimeType: 'application/pdf',
      originalFilename: 'answer.pdf',
    }),
    (error) => error.code === 'DOCUMENT_TEXT_TOO_LARGE',
  );
});

test('validates every criterion mark and calculates the total from validated marks', () => {
  const evaluation = validateEvaluationOutput(responseFor(), rubric);
  assert.deepEqual(evaluation.criteria.map((item) => item.suggestedMark), [4.25, 3]);
  assert.equal(evaluation.totalSuggestedMarks, 7.25);
});

test('rejects out-of-range, duplicate, missing, malformed and imprecise AI output', () => {
  const overMaximum = responseFor();
  overMaximum.criteria[0].suggestedMark = 5.01;
  expectInvalidOutput(overMaximum);

  const duplicate = responseFor();
  duplicate.criteria[1].criterionId = '11';
  expectInvalidOutput(duplicate);

  expectInvalidOutput({ criteria: [responseFor().criteria[0]] });
  expectInvalidOutput('{invalid json');

  const tooPrecise = responseFor();
  tooPrecise.criteria[0].suggestedMark = 1.234;
  expectInvalidOutput(tooPrecise);

  const extraProperty = responseFor();
  extraProperty.total = 7.25;
  expectInvalidOutput(extraProperty);
});

test('Gemini adapter sends extracted text and rubric through a mocked provider request', async () => {
  let request;
  const adapter = createGeminiAdapter({
    apiKey: 'test-key-not-a-real-credential',
    fetchImpl: async (url, options) => {
      request = { url, options };
      return {
        ok: true,
        json: async () => ({
          candidates: [{ content: { parts: [{ text: JSON.stringify(responseFor()) }] } }],
        }),
      };
    },
  });
  const result = await adapter.evaluate({
    submissionText: 'Only extracted answer text',
    rubric,
  });

  assert.equal(result, JSON.stringify(responseFor()));
  assert.match(request.url, /gemini-3\.5-flash-lite/);
  assert.equal(request.options.headers['x-goog-api-key'], 'test-key-not-a-real-credential');
  const body = JSON.parse(request.options.body);
  assert.match(body.contents[0].parts[0].text, /Only extracted answer text/);
  assert.doesNotMatch(body.contents[0].parts[0].text, /storageKey|originalFilename|file bytes/i);
});

test('Gemini adapter reports retryable provider failures without a live API call', async () => {
  const adapter = createGeminiAdapter({
    apiKey: 'test-key',
    fetchImpl: async () => ({ ok: false, status: 503 }),
  });
  await assert.rejects(
    adapter.evaluate({ submissionText: 'answer', rubric }),
    (error) => error instanceof EvaluationError
      && error.code === 'AI_PROVIDER_UNAVAILABLE'
      && error.retryable,
  );
});

test('Gemini adapter marks permanent provider rejection for manual attention', async () => {
  const adapter = createGeminiAdapter({
    apiKey: 'test-key',
    fetchImpl: async () => ({ ok: false, status: 400 }),
  });
  await assert.rejects(
    adapter.evaluate({ submissionText: 'answer', rubric }),
    (error) => error instanceof EvaluationError
      && error.code === 'AI_PROVIDER_REJECTED'
      && !error.retryable,
  );
});

test('Gemini adapter reports an unavailable model as a configuration error', async () => {
  const adapter = createGeminiAdapter({
    apiKey: 'test-key',
    fetchImpl: async () => ({ ok: false, status: 404 }),
  });
  await assert.rejects(
    adapter.evaluate({ submissionText: 'answer', rubric }),
    (error) => error instanceof EvaluationError
      && error.code === 'AI_MODEL_NOT_FOUND'
      && !error.retryable,
  );
});

test('worker persists validated AI suggestions without accepting document bytes as provider input', async (t) => {
  let providerInput;
  const harness = await createWorkerHarness(t, {
    aiAdapter: {
      provider: 'mock',
      model: 'test',
      async evaluate(input) {
        providerInput = input;
        return responseFor();
      },
    },
  });

  const result = await harness.worker.runOne();
  assert.equal(result.status, 'ready_for_review');
  assert.deepEqual(Object.keys(providerInput).sort(), ['rubric', 'submissionText']);
  assert.equal(harness.state.evaluation.totalSuggestedMarks, 7.25);
  assert.equal(harness.state.status, 'ready_for_review');
});

test('worker flags invalid AI output for attention and retries transient API failures', async (t) => {
  const invalid = responseFor();
  invalid.criteria[0].suggestedMark = 500;
  const invalidHarness = await createWorkerHarness(t, {
    aiAdapter: { evaluate: async () => invalid },
  });
  const invalidResult = await invalidHarness.worker.runOne();
  assert.equal(invalidResult.status, 'needs_attention');
  assert.equal(invalidResult.errorCode, 'AI_INVALID_OUTPUT');
  assert.equal(invalidHarness.state.evaluation, null);

  const retryHarness = await createWorkerHarness(t, {
    aiAdapter: {
      async evaluate() {
        throw new EvaluationError('AI_PROVIDER_UNAVAILABLE', 'Unavailable.', true);
      },
    },
  });
  assert.equal((await retryHarness.worker.runOne()).status, 'queued');
  assert.equal((await retryHarness.worker.runOne()).status, 'queued');
  assert.equal((await retryHarness.worker.runOne()).status, 'needs_attention');
  assert.equal(retryHarness.state.failures.length, 3);
  assert.equal(retryHarness.state.evaluation, null);

  const permanentHarness = await createWorkerHarness(t, {
    aiAdapter: {
      async evaluate() {
        throw new EvaluationError('AI_PROVIDER_REJECTED', 'Rejected.', false);
      },
    },
  });
  const permanent = await permanentHarness.worker.runOne();
  assert.equal(permanent.status, 'needs_attention');
  assert.equal(permanent.errorCode, 'AI_PROVIDER_REJECTED');
  assert.equal(permanentHarness.state.evaluation, null);
});

test('worker marks unreadable files for manual attention and ignores superseded work', async (t) => {
  const unreadableHarness = await createWorkerHarness(t, {
    buffer: Buffer.alloc(0),
    extractDocumentText,
    aiAdapter: { evaluate: async () => assert.fail('AI must not receive unreadable files') },
  });
  const unreadable = await unreadableHarness.worker.runOne();
  assert.equal(unreadable.status, 'needs_attention');
  assert.equal(unreadable.errorCode, 'DOCUMENT_UNREADABLE');

  const staleHarness = await createWorkerHarness(t, {
    aiAdapter: {
      async evaluate() {
        staleHarness.state.current = false;
        return responseFor();
      },
    },
  });
  const stale = await staleHarness.worker.runOne();
  assert.equal(stale.status, 'superseded');
  assert.equal(staleHarness.state.evaluation, null);
});

test('worker can reclaim an expired lease after a simulated restart', async (t) => {
  const harness = await createWorkerHarness(t, {
    initialStatus: 'processing',
    initialAttemptCount: 1,
    lockedUntil: Date.now() - 1000,
  });

  const result = await harness.worker.runOne();
  assert.equal(result.status, 'ready_for_review');
  assert.equal(harness.state.attemptCount, 2);
});

test('evaluation status service restricts results to the owning teacher', async () => {
  const repository = {
    async listAssignmentStatuses() {
      return [{
        studentId: '9',
        status: 'ready_for_review',
        submissionId: '17',
        reviewed: false,
      }];
    },
  };
  const classrooms = {
    async findById(id) {
      return { id, teacherId: '3' };
    },
  };
  const assignments = {
    async findById(id) {
      return { id, classroomId: '5' };
    },
  };
  const service = createEvaluationService(repository, assignments, classrooms);

  assert.deepEqual(
    await service.listAssignmentStatuses({ id: '3', role: 'Teacher' }, '5', '7'),
    {
      students: [{
        studentId: '9',
        status: 'ready_for_review',
        submissionId: '17',
        reviewed: false,
      }],
      allSubmittedReviewed: false,
    },
  );
  await assert.rejects(
    service.listAssignmentStatuses({ id: '4', role: 'Teacher' }, '5', '7'),
    (error) => error.statusCode === 404,
  );
  await assert.rejects(
    service.listAssignmentStatuses({ id: '3', role: 'Student' }, '5', '7'),
    (error) => error.statusCode === 403,
  );
});

test('evaluation status route returns no marks and rejects Students and foreign teachers', async () => {
  const users = new Map([
    ['3', { id: '3', role: 'Teacher' }],
    ['4', { id: '4', role: 'Teacher' }],
    ['9', { id: '9', role: 'Student' }],
  ]);
  const userRepository = {
    async findById(id) {
      return users.get(String(id));
    },
  };
  const service = createEvaluationService(
    {
      async listAssignmentStatuses() {
        return [{
          studentId: '9',
          email: 'student@example.test',
          submissionId: '17',
          status: 'ready_for_review',
          reviewed: false,
          errorCode: null,
          errorMessage: null,
          completedAt: null,
        }];
      },
    },
    { async findById() { return { id: '7', classroomId: '5' }; } },
    { async findById() { return { id: '5', teacherId: '3' }; } },
  );
  const app = express();
  app.use((req, _res, next) => {
    req.session = {
      userId: req.get('x-user-id'),
      role: req.get('x-user-role'),
    };
    next();
  });
  app.use(
    '/api/classrooms',
    createEvaluationRouter(
      createEvaluationController(service),
      userRepository,
      ['http://localhost:5173'],
    ),
  );
  app.use(errorHandler);
  const server = await new Promise((resolve) => {
    const listener = app.listen(0, () => resolve(listener));
  });

  try {
    const base = `http://127.0.0.1:${server.address().port}/api/classrooms/5/assignments/7/evaluations`;
    const teacherResponse = await fetch(base, {
      headers: { 'x-user-id': '3', 'x-user-role': 'Teacher' },
    });
    assert.equal(teacherResponse.status, 200);
    const payload = await teacherResponse.json();
    assert.equal(payload.students[0].status, 'ready_for_review');
    assert.equal(payload.students[0].reviewed, false);
    assert.equal(payload.allSubmittedReviewed, false);
    assert.equal(Object.prototype.hasOwnProperty.call(payload.students[0], 'marks'), false);

    const studentResponse = await fetch(base, {
      headers: { 'x-user-id': '9', 'x-user-role': 'Student' },
    });
    assert.equal(studentResponse.status, 403);

    const foreignTeacherResponse = await fetch(base, {
      headers: { 'x-user-id': '4', 'x-user-role': 'Teacher' },
    });
    assert.equal(foreignTeacherResponse.status, 404);
  } finally {
    await new Promise((resolve, reject) => {
      server.close((error) => (error ? reject(error) : resolve()));
    });
  }
});

test('PostgreSQL queues accepted submissions, rejects stale completion and recovers after restart', {
  skip: !process.env.DATABASE_URL,
}, async (t) => {
  const suffix = randomUUID().replace(/-/g, '');
  const emails = [`teacher-${suffix}@example.test`, `student-${suffix}@example.test`];
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 's05-postgres-'));
  let teacherId;
  let studentId;
  let classroomId;
  let assignmentId;

  async function createAcceptedSubmission(buffer) {
    const storageKey = `${randomUUID()}.pdf`;
    const filePath = path.join(root, storageKey);
    const created = await submissionRepository.createAcceptedWithTransaction({
      classroomId,
      assignmentId,
      studentId,
      originalFilename: 'answer.pdf',
      mimeType: 'application/pdf',
      fileSizeBytes: buffer.length,
      sha256: createHash('sha256').update(buffer).digest('hex'),
      storageKey,
      writeFile: () => fs.writeFile(filePath, buffer, { flag: 'wx', mode: 0o600 }),
      removeFile: () => fs.unlink(filePath),
    });
    assert.equal(created.type, 'CREATED');
    return created.submission.id;
  }

  try {
    for (const name of [
      '001_create_s01_tables.sql',
      '002_create_s02_classrooms.sql',
      '003_create_s03_assignments.sql',
      '004_create_s04_submissions.sql',
      '005_create_s05_evaluations.sql',
    ]) {
      await database.query(await fs.readFile(
        path.join(__dirname, '..', 'migrations', name),
        'utf8',
      ));
    }

    const teacher = await database.query(
      'INSERT INTO users (email, password_hash, role) VALUES ($1, $2, $3) RETURNING id',
      [emails[0], 'test-hash', 'Teacher'],
    );
    teacherId = teacher.rows[0].id;
    const student = await database.query(
      'INSERT INTO users (email, password_hash, role) VALUES ($1, $2, $3) RETURNING id',
      [emails[1], 'test-hash', 'Student'],
    );
    studentId = student.rows[0].id;
    const classroom = await database.query(
      `INSERT INTO classrooms (teacher_id, name, join_code)
       VALUES ($1, $2, $3) RETURNING id`,
      [
        teacherId,
        `S05 ${suffix.slice(0, 12)}`,
        suffix.slice(0, 10).toUpperCase().replace(/0/g, '2').replace(/1/g, '3'),
      ],
    );
    classroomId = classroom.rows[0].id;
    await database.query(
      'INSERT INTO classroom_memberships (classroom_id, student_id) VALUES ($1, $2)',
      [classroomId, studentId],
    );
    const assignment = await database.query(
      `INSERT INTO assignments (classroom_id, title, description, deadline)
       VALUES ($1, $2, $3, NOW() + INTERVAL '1 hour') RETURNING id`,
      [classroomId, `S05 ${suffix.slice(0, 12)}`, 'Synthetic test assignment'],
    );
    assignmentId = assignment.rows[0].id;
    await database.query(
      `INSERT INTO rubric_criteria (assignment_id, name, description, max_mark, position)
       VALUES ($1, 'Accuracy', 'Correct answer', 5, 1),
              ($1, 'Reasoning', 'Clear reasoning', 4, 2)`,
      [assignmentId],
    );

    const oldSubmissionId = await createAcceptedSubmission(createPdf('Old answer'));
    assert.equal(
      await evaluationRepository.claimNext({
        leaseMs: 300000,
        maxAttempts: 3,
        workerId: 'early-worker',
      }),
      null,
    );
    await database.query(
      `UPDATE submissions
       SET submitted_at = NOW() - INTERVAL '2 minutes'
       WHERE id = $1`,
      [oldSubmissionId],
    );
    await database.query(
      'UPDATE assignments SET deadline = NOW() - INTERVAL \'1 minute\' WHERE id = $1',
      [assignmentId],
    );
    const oldJob = await evaluationRepository.claimNext({
      leaseMs: 300000,
      maxAttempts: 3,
      workerId: 'old-worker',
    });
    assert.ok(oldJob);
    const oldContext = await evaluationRepository.getContext(oldJob);
    assert.equal(String(oldContext.submissionId), String(oldSubmissionId));

    await database.query(
      'UPDATE assignments SET deadline = NOW() + INTERVAL \'1 hour\' WHERE id = $1',
      [assignmentId],
    );
    const latestSubmissionId = await createAcceptedSubmission(createPdf('Latest answer'));
    await database.query(
      `UPDATE submissions
       SET submitted_at = NOW() - INTERVAL '1 minute'
       WHERE id = $1`,
      [latestSubmissionId],
    );
    await database.query(
      'UPDATE assignments SET deadline = NOW() - INTERVAL \'30 seconds\' WHERE id = $1',
      [assignmentId],
    );

    const staleSaved = await evaluationRepository.complete(
      oldJob,
      oldContext,
      validateEvaluationOutput(responseFor(oldContext.criteria), oldContext.criteria),
      { provider: 'mock', model: 'test' },
    );
    assert.equal(staleSaved, false);

    const latestJob = await database.query(
      `UPDATE evaluation_jobs
       SET status = 'processing',
           attempt_count = 1,
           locked_until = NOW() - INTERVAL '1 second',
           lease_token = $2
       WHERE submission_id = $1
       RETURNING id`,
      [latestSubmissionId, randomUUID()],
    );
    assert.equal(latestJob.rowCount, 1);

    let claimedJob;
    let claimedContext;
    let completedEvaluation;
    let completionMetadata;
    const workerRepository = {
      async claimNext(options) {
        claimedJob = await evaluationRepository.claimNext(options);
        return claimedJob;
      },
      async getContext(job) {
        claimedContext = await evaluationRepository.getContext(job);
        return claimedContext;
      },
      async complete(job, context, evaluation, metadata) {
        completedEvaluation = evaluation;
        completionMetadata = metadata;
        return evaluationRepository.complete(job, context, evaluation, metadata);
      },
      fail: evaluationRepository.fail,
    };
    const worker = createEvaluationWorker({
      repository: workerRepository,
      aiAdapter: {
        provider: 'mock',
        model: 'test',
        async evaluate({ submissionText, rubric: contextRubric }) {
          assert.match(submissionText, /Latest answer/);
          return responseFor(contextRubric);
        },
      },
      initializeStorage: async () => ({ root, graceHours: 24 }),
      extractDocumentText,
      logger: { warn() {}, error() {} },
    });
    const result = await worker.runOne();
    assert.equal(result.status, 'ready_for_review');
    assert.equal(
      await evaluationRepository.complete(
        claimedJob,
        claimedContext,
        completedEvaluation,
        completionMetadata,
      ),
      false,
    );

    const persisted = await database.query(
      `SELECT e.submission_id AS "submissionId",
              e.total_suggested_marks AS "totalMarks",
              j.status,
              j.attempt_count AS "attemptCount",
              COUNT(ec.id)::INTEGER AS "criterionCount",
              SUM(ec.suggested_mark) AS "criterionTotal"
       FROM evaluations e
       JOIN evaluation_jobs j ON j.id = e.job_id
       JOIN evaluation_criteria ec ON ec.evaluation_id = e.id
       WHERE e.assignment_id = $1
       GROUP BY e.id, j.status, j.attempt_count`,
      [assignmentId],
    );
    assert.equal(persisted.rowCount, 1);
    assert.equal(String(persisted.rows[0].submissionId), String(latestSubmissionId));
    assert.equal(Number(persisted.rows[0].totalMarks), 7.25);
    assert.equal(Number(persisted.rows[0].criterionTotal), 7.25);
    assert.equal(persisted.rows[0].criterionCount, 2);
    assert.equal(persisted.rows[0].status, 'ready_for_review');
    assert.equal(persisted.rows[0].attemptCount, 2);

    const statuses = await evaluationRepository.listAssignmentStatuses(classroomId, assignmentId);
    assert.equal(statuses.length, 1);
    assert.equal(statuses[0].status, 'ready_for_review');
    assert.equal(statuses[0].submissionId, String(latestSubmissionId));
    assert.equal(statuses[0].reviewed, false);
    assert.equal(Object.prototype.hasOwnProperty.call(statuses[0], 'marks'), false);
  } finally {
    if (assignmentId) {
      await database.query(
        `DELETE FROM evaluation_criteria
         WHERE evaluation_id IN (SELECT id FROM evaluations WHERE assignment_id = $1)`,
        [assignmentId],
      );
      await database.query('DELETE FROM evaluations WHERE assignment_id = $1', [assignmentId]);
      await database.query('DELETE FROM evaluation_jobs WHERE assignment_id = $1', [assignmentId]);
      await database.query('DELETE FROM submissions WHERE assignment_id = $1', [assignmentId]);
      await database.query('DELETE FROM assignments WHERE id = $1', [assignmentId]);
    }
    if (classroomId) {
      await database.query('DELETE FROM classroom_memberships WHERE classroom_id = $1', [classroomId]);
      await database.query('DELETE FROM classrooms WHERE id = $1', [classroomId]);
    }
    if (teacherId) {
      await database.query('DELETE FROM users WHERE id = $1', [teacherId]);
    }
    if (studentId) {
      await database.query('DELETE FROM users WHERE id = $1', [studentId]);
    }
    await fs.rm(root, { recursive: true, force: true });
  }
});
