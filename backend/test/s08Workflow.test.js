// S08 cross-slice tests. These drive the real application (src/app.js) over
// HTTP with real PostgreSQL-backed sessions, real CSRF tokens and the real
// upload, extraction, worker, review and release code. Only the AI provider
// is replaced by a controllable mock; Gemini is never called.
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const { randomUUID } = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');

const EvaluationError = require('../src/services/ai/evaluationError');
const { createDocx, createPdf } = require('../test-support/s05Fixtures');

const hasDatabase = Boolean(process.env.DATABASE_URL);
const ORIGIN = process.env.FRONTEND_ORIGIN || 'http://localhost:5173';
const PASSWORD = 'correct-horse-battery';
const suffix = randomUUID().replace(/-/g, '').slice(0, 12);
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

let database;
let server;
let baseUrl;
let worker;
let storageRoot;
let aiMode = 'ok';
const createdEmails = [];

function createClient() {
  let cookie = '';
  let csrfToken = '';
  return {
    setCsrf(value) { csrfToken = value || ''; },
    clearCsrf() { csrfToken = ''; },
    async call(pathName, { method = 'GET', body, form, origin = ORIGIN, headers = {} } = {}) {
      const requestHeaders = { ...headers };
      if (cookie) requestHeaders.Cookie = cookie;
      if (method !== 'GET') {
        if (origin) requestHeaders.Origin = origin;
        if (csrfToken) requestHeaders['X-CSRF-Token'] = csrfToken;
      }
      let payload;
      if (form) {
        payload = form;
      } else if (body !== undefined) {
        requestHeaders['Content-Type'] = 'application/json';
        payload = JSON.stringify(body);
      }
      const response = await fetch(`${baseUrl}${pathName}`, {
        method,
        headers: requestHeaders,
        body: payload,
      });
      const setCookie = response.headers.getSetCookie();
      if (setCookie.length) {
        cookie = setCookie[0].split(';')[0];
      }
      const text = await response.text();
      let json = null;
      try { json = text ? JSON.parse(text) : null; } catch { json = null; }
      return { status: response.status, json, text, headers: response.headers, setCookie };
    },
  };
}

async function registerAndLogin(label, role) {
  const email = `s08-${label}-${suffix}@example.test`;
  createdEmails.push(email);
  const client = createClient();
  const registered = await client.call('/api/auth/register', {
    method: 'POST',
    body: { email, password: PASSWORD, role },
  });
  assert.equal(registered.status, 201);
  const login = await client.call('/api/auth/login', {
    method: 'POST',
    body: { email, password: PASSWORD },
  });
  assert.equal(login.status, 200);
  client.setCsrf(login.json.csrfToken);
  client.email = email;
  client.userId = String(login.json.user.id);
  return client;
}

function upload(client, basePath, filename, buffer, type = 'application/pdf') {
  const form = new FormData();
  form.append('file', new Blob([buffer], { type }), filename);
  return client.call(`${basePath}/submissions`, { method: 'POST', form });
}

async function jobFor(submissionId) {
  const result = await database.query(
    `SELECT status, attempt_count AS "attemptCount", retry_count AS "retryCount",
            last_error_code AS "errorCode",
            EXTRACT(EPOCH FROM (available_at - NOW())) AS "availableInSeconds"
     FROM evaluation_jobs WHERE submission_id = $1`,
    [submissionId],
  );
  return result.rows[0];
}

async function runWorkerUntil(submissionId, statuses) {
  for (let attempt = 0; attempt < 15; attempt += 1) {
    const job = await jobFor(submissionId);
    if (statuses.includes(job.status)) {
      return job;
    }
    await worker.runOne();
  }
  return jobFor(submissionId);
}

test.before(async () => {
  if (!hasDatabase) {
    return;
  }
  storageRoot = fs.mkdtempSync(path.join(os.tmpdir(), 's08-submissions-'));
  process.env.SUBMISSION_STORAGE_DIR = storageRoot;
  process.env.FRONTEND_ORIGIN = ORIGIN;

  database = require('../src/config/database');
  const migrationsDirectory = path.join(__dirname, '..', 'migrations');
  for (const name of fs.readdirSync(migrationsDirectory).sort()) {
    await database.query(fs.readFileSync(path.join(migrationsDirectory, name), 'utf8'));
  }

  const app = require('../src/app');
  server = app.listen(0);
  await new Promise((resolve, reject) => {
    server.once('listening', resolve);
    server.once('error', reject);
  });
  baseUrl = `http://127.0.0.1:${server.address().port}`;

  const evaluationRepository = require('../src/repositories/evaluationRepository');
  const { initializeSubmissionStorage } = require('../src/services/submissionStorageService');
  const { createEvaluationWorker } = require('../src/workers/evaluationWorker');
  worker = createEvaluationWorker({
    repository: evaluationRepository,
    initializeStorage: initializeSubmissionStorage,
    logger: { warn() {}, error() {} },
    aiAdapter: {
      provider: 'mock',
      model: 's08-test',
      async evaluate({ submissionText, rubric }) {
        if (aiMode === 'rate-limited') {
          throw new EvaluationError('AI_RATE_LIMITED', 'Rate limited.', true);
        }
        if (aiMode === 'not-configured') {
          throw new EvaluationError('AI_NOT_CONFIGURED', 'Gemini is not configured.');
        }
        assert.ok(submissionText.length > 0);
        return {
          criteria: rubric.map((criterion) => ({
            criterionId: String(criterion.id),
            suggestedMark: Math.round(criterion.maxMark * 50) / 100,
            explanation: `Mock explanation for ${criterion.name}.`,
          })),
        };
      },
    },
  });
});

test.after(async () => {
  if (!hasDatabase) {
    return;
  }
  if (server) {
    await new Promise((resolve) => server.close(resolve));
  }
  const users = await database.query(
    'SELECT id FROM users WHERE email = ANY($1::text[])',
    [createdEmails],
  );
  const userIds = users.rows.map((row) => row.id);
  const classrooms = await database.query(
    'SELECT id FROM classrooms WHERE teacher_id = ANY($1::bigint[])',
    [userIds],
  );
  const classroomIds = classrooms.rows.map((row) => row.id);
  const assignments = await database.query(
    'SELECT id FROM assignments WHERE classroom_id = ANY($1::bigint[])',
    [classroomIds],
  );
  const assignmentIds = assignments.rows.map((row) => row.id);
  await database.query('DELETE FROM final_results WHERE assignment_id = ANY($1::bigint[])', [assignmentIds]);
  await database.query('DELETE FROM evaluations WHERE assignment_id = ANY($1::bigint[])', [assignmentIds]);
  await database.query('DELETE FROM evaluation_jobs WHERE assignment_id = ANY($1::bigint[])', [assignmentIds]);
  await database.query('DELETE FROM submissions WHERE assignment_id = ANY($1::bigint[])', [assignmentIds]);
  await database.query('DELETE FROM assignments WHERE id = ANY($1::bigint[])', [assignmentIds]);
  await database.query('DELETE FROM classroom_memberships WHERE classroom_id = ANY($1::bigint[])', [classroomIds]);
  await database.query('DELETE FROM classrooms WHERE id = ANY($1::bigint[])', [classroomIds]);
  await database.query('DELETE FROM rubric_templates WHERE teacher_id = ANY($1::bigint[])', [userIds]);
  await database.query(
    `DELETE FROM user_sessions WHERE (sess ->> 'userId') = ANY($1::text[])`,
    [userIds.map(String)],
  );
  await database.query('DELETE FROM users WHERE id = ANY($1::bigint[])', [userIds]);
  await database.end();
  fs.rmSync(storageRoot, { recursive: true, force: true });
});

test('S08 complete workflow through the real application wiring', { skip: !hasDatabase }, async () => {
  // --- registration, login, password policy
  const weak = await createClient().call('/api/auth/register', {
    method: 'POST',
    body: { email: `s08-weak-${suffix}@example.test`, password: 'short', role: 'Student' },
  });
  assert.equal(weak.status, 400);
  assert.equal(weak.json.error.code, 'WEAK_PASSWORD');

  const teacher = await registerAndLogin('teacher', 'Teacher');
  const otherTeacher = await registerAndLogin('teacher2', 'Teacher');
  const studentA = await registerAndLogin('a', 'Student');
  const studentB = await registerAndLogin('b', 'Student');
  const studentC = await registerAndLogin('c', 'Student');
  const outsider = await registerAndLogin('outsider', 'Student');

  // --- security headers and real CSRF enforcement
  const me = await teacher.call('/api/auth/me');
  assert.equal(me.status, 200);
  assert.equal(me.headers.get('x-powered-by'), null);
  assert.equal(me.headers.get('x-content-type-options'), 'nosniff');
  assert.equal(me.headers.get('x-frame-options'), 'DENY');

  const withoutCsrf = createClient();
  const csrfLogin = await withoutCsrf.call('/api/auth/login', {
    method: 'POST',
    body: { email: teacher.email, password: PASSWORD },
  });
  assert.equal(csrfLogin.status, 200);
  const rejected = await withoutCsrf.call('/api/classrooms', { method: 'POST', body: { name: 'No token' } });
  assert.equal(rejected.status, 403);
  assert.equal(rejected.json.error.code, 'INVALID_CSRF_TOKEN');
  const wrongOrigin = await teacher.call('/api/classrooms', {
    method: 'POST',
    body: { name: 'Wrong origin' },
    origin: 'https://untrusted.example',
  });
  assert.equal(wrongOrigin.status, 403);

  // --- classroom and membership
  const classroom = await teacher.call('/api/classrooms', { method: 'POST', body: { name: 'S08 classroom' } });
  assert.equal(classroom.status, 201);
  const classroomId = classroom.json.classroom.id;
  for (const student of [studentA, studentB, studentC]) {
    const joined = await student.call('/api/classrooms/join', {
      method: 'POST',
      body: { joinCode: classroom.json.classroom.joinCode },
    });
    assert.equal(joined.status, 200);
  }

  // --- rubric templates (FR-20)
  const template = await teacher.call('/api/rubric-templates', {
    method: 'POST',
    body: {
      name: 'Essay rubric',
      criteria: [
        { name: 'Argument', description: 'Clear thesis', maxMark: 6 },
        { name: 'Evidence', description: 'Uses sources', maxMark: 4.5 },
      ],
    },
  });
  assert.equal(template.status, 201);
  const templateId = template.json.template.id;
  assert.equal((await studentA.call('/api/rubric-templates')).status, 403);
  assert.deepEqual((await otherTeacher.call('/api/rubric-templates')).json.templates, []);
  const foreignEdit = await otherTeacher.call(`/api/rubric-templates/${templateId}`, {
    method: 'PATCH',
    body: { name: 'Hijacked', criteria: [{ name: 'X', maxMark: 1 }] },
  });
  assert.equal(foreignEdit.status, 404);

  // --- assignment created from the template's criteria
  const listedTemplate = (await teacher.call('/api/rubric-templates')).json.templates[0];
  const created = await teacher.call(`/api/classrooms/${classroomId}/assignments`, {
    method: 'POST',
    body: {
      title: 'S08 essay',
      description: 'Synthetic test assignment',
      deadline: new Date(Date.now() + 6000).toISOString(),
      rubric: listedTemplate.criteria,
    },
  });
  assert.equal(created.status, 201);
  const assignment = created.json.assignment;
  assert.equal(assignment.totalMarks, 10.5);
  const base = `/api/classrooms/${classroomId}/assignments/${assignment.id}`;

  // Editing and deleting the template leaves the assignment rubric untouched.
  const templateEdit = await teacher.call(`/api/rubric-templates/${templateId}`, {
    method: 'PATCH',
    body: { name: 'Essay rubric v2', criteria: [{ name: 'Only one', maxMark: 1 }] },
  });
  assert.equal(templateEdit.status, 200);
  assert.equal((await teacher.call(`/api/rubric-templates/${templateId}`, { method: 'DELETE' })).status, 204);
  const afterTemplateChange = await teacher.call(base);
  assert.deepEqual(
    afterTemplateChange.json.assignment.rubric.map((criterion) => [criterion.name, criterion.maxMark]),
    [['Argument', 6], ['Evidence', 4.5]],
  );

  // --- submissions: invalid, unauthorised, valid, resubmission, UTF-8 name
  const fakePdf = await upload(studentA, base, 'fake.pdf', Buffer.from('this is not a pdf'));
  assert.equal(fakePdf.status, 400);
  assert.equal(fakePdf.json.error.code, 'INVALID_FILE_SIGNATURE');
  const wrongType = await upload(studentA, base, 'notes.txt', Buffer.from('text'), 'text/plain');
  assert.equal(wrongType.status, 400);
  assert.equal(wrongType.json.error.code, 'UNSUPPORTED_FILE_TYPE');
  assert.equal((await upload(outsider, base, 'x.pdf', createPdf('outsider'))).status, 404);
  assert.equal((await upload(teacher, base, 'x.pdf', createPdf('teacher'))).status, 403);

  const first = await upload(studentA, base, 'first.pdf', createPdf('First version of the essay'));
  assert.equal(first.status, 201);
  const unicodeName = 'رپورٹ-final-é.pdf';
  const second = await upload(studentA, base, unicodeName, createPdf('Second version of the essay'));
  assert.equal(second.status, 201);
  assert.equal(second.json.submission.originalFilename, unicodeName);
  const firstId = first.json.submission.id;
  const secondId = second.json.submission.id;
  const docx = await upload(
    studentB,
    base,
    'answer.docx',
    createDocx('Student B answer text'),
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  );
  assert.equal(docx.status, 201);
  const docxId = docx.json.submission.id;

  // Rubric is locked once submissions exist.
  const lockedRubric = await teacher.call(base, {
    method: 'PATCH',
    body: { rubric: [{ name: 'Changed', maxMark: 1 }] },
  });
  assert.equal(lockedRubric.status, 409);
  assert.equal(lockedRubric.json.error.code, 'RUBRIC_LOCKED');

  // --- receipts for every accepted version (SUB-02); downloads latest only
  const versions = await studentA.call(`${base}/submissions/me/versions`);
  assert.deepEqual(versions.json.versions.map((version) => [version.id, version.status]), [
    [secondId, 'accepted'],
    [firstId, 'superseded'],
  ]);
  const oldReceipt = await studentA.call(`${base}/submissions/${firstId}/receipt`);
  assert.equal(oldReceipt.status, 200);
  assert.match(oldReceipt.text, /Status: Superseded/);
  assert.match((await studentA.call(`${base}/submissions/${secondId}/receipt`)).text, /Status: Accepted/);
  assert.equal((await studentA.call(`${base}/submissions/${firstId}/download`)).status, 404);
  assert.equal((await studentB.call(`${base}/submissions/${firstId}/receipt`)).status, 403);
  assert.equal((await studentB.call(`${base}/submissions/${secondId}/download`)).status, 403);
  assert.equal((await outsider.call(`${base}/submissions/${secondId}/receipt`)).status, 404);
  assert.equal((await otherTeacher.call(`${base}/submissions/${secondId}/download`)).status, 404);
  const teacherDownload = await teacher.call(`${base}/submissions/${secondId}/download`);
  assert.equal(teacherDownload.status, 200);
  assert.ok(
    teacherDownload.headers.get('content-disposition')
      .includes(`filename*=UTF-8''${encodeURIComponent(unicodeName)}`),
  );

  // --- deadline policy while submissions are open (ASG-01)
  const earlier = await teacher.call(base, {
    method: 'PATCH',
    body: { deadline: new Date(Date.now() + 1000).toISOString() },
  });
  assert.equal(earlier.status, 409);
  assert.equal(earlier.json.error.code, 'DEADLINE_CAN_ONLY_BE_EXTENDED');
  const titleOnly = await teacher.call(base, { method: 'PATCH', body: { title: 'S08 essay (edited)' } });
  assert.equal(titleOnly.status, 200);
  const extended = await teacher.call(base, {
    method: 'PATCH',
    body: { deadline: new Date(new Date(assignment.deadline).getTime() + 1000).toISOString() },
  });
  assert.equal(extended.status, 200);

  // --- nothing is reviewable or visible before the deadline
  assert.equal((await teacher.call(`${base}/evaluations/${secondId}/review`)).status, 409);
  assert.deepEqual((await studentA.call(`${base}/results/me`)).json, { released: false });
  assert.equal((await teacher.call(`${base}/results/export`)).status, 409);

  const deadline = new Date((await teacher.call(base)).json.assignment.deadline).getTime();
  await sleep(Math.max(0, deadline - Date.now()) + 400);

  const late = await upload(studentC, base, 'late.pdf', createPdf('late'));
  assert.equal(late.status, 400);
  assert.equal(late.json.error.code, 'ASSIGNMENT_DEADLINE_PASSED');
  const afterClose = await teacher.call(base, {
    method: 'PATCH',
    body: { deadline: new Date(Date.now() + 3600000).toISOString() },
  });
  assert.equal(afterClose.status, 409);
  assert.equal(afterClose.json.error.code, 'DEADLINE_LOCKED_SUBMISSIONS_CLOSED');

  // --- AI failure, rate-limit backoff and teacher retry (AI-01, AI-02)
  aiMode = 'rate-limited';
  await worker.runOne();
  const rateLimited = await jobFor(secondId);
  assert.equal(rateLimited.status, 'queued');
  assert.equal(rateLimited.attemptCount, 1);
  assert.ok(Number(rateLimited.availableInSeconds) > 20, 'rate-limited retry waits about 30 seconds');

  aiMode = 'not-configured';
  const failed = await runWorkerUntil(docxId, ['needs_attention']);
  assert.equal(failed.status, 'needs_attention');
  assert.equal(failed.errorCode, 'AI_NOT_CONFIGURED');

  const retryPath = `${base}/evaluations/${docxId}/retry`;
  assert.equal((await studentB.call(retryPath, { method: 'POST' })).status, 403);
  assert.equal((await otherTeacher.call(retryPath, { method: 'POST' })).status, 404);
  const retryWithoutToken = createClient();
  await retryWithoutToken.call('/api/auth/login', { method: 'POST', body: { email: teacher.email, password: PASSWORD } });
  assert.equal((await retryWithoutToken.call(retryPath, { method: 'POST' })).status, 403);
  const superseded = await teacher.call(`${base}/evaluations/${firstId}/retry`, { method: 'POST' });
  assert.equal(superseded.status, 409);
  assert.equal(superseded.json.error.code, 'SUBMISSION_SUPERSEDED');

  aiMode = 'ok';
  const retried = await teacher.call(retryPath, { method: 'POST' });
  assert.equal(retried.status, 200);
  assert.deepEqual(retried.json.job, { submissionId: docxId, status: 'queued' });
  const repeated = await teacher.call(retryPath, { method: 'POST' });
  assert.equal(repeated.status, 409);
  assert.equal(repeated.json.error.code, 'RETRY_NOT_AVAILABLE');
  const recovered = await runWorkerUntil(docxId, ['ready_for_review', 'needs_attention']);
  assert.equal(recovered.status, 'ready_for_review');
  assert.equal(recovered.retryCount, 1);

  // The rate-limited job becomes claimable once its delay has elapsed.
  await database.query('UPDATE evaluation_jobs SET available_at = NOW() WHERE submission_id = $1', [secondId]);
  assert.equal((await runWorkerUntil(secondId, ['ready_for_review', 'needs_attention'])).status, 'ready_for_review');
  const evaluationCount = await database.query(
    'SELECT COUNT(*)::INTEGER AS count FROM evaluations WHERE assignment_id = $1',
    [assignment.id],
  );
  assert.equal(evaluationCount.rows[0].count, 2);
  assert.equal(
    (await database.query('SELECT COUNT(*)::INTEGER AS count FROM evaluations WHERE submission_id = $1', [firstId])).rows[0].count,
    0,
    'the superseded version is never evaluated',
  );

  // --- teacher review
  const roster = await teacher.call(`${base}/evaluations`);
  assert.equal(roster.status, 200);
  assert.equal(roster.json.students.length, 3);
  assert.equal((await studentA.call(`${base}/evaluations`)).status, 403);
  const review = await teacher.call(`${base}/evaluations/${secondId}/review`);
  assert.equal(review.status, 200);
  assert.equal(review.json.review.suggestions.length, 2);
  assert.equal(review.json.review.suggestions[0].suggestedMark, '3.00');
  const rubric = assignment.rubric;
  const marks = (firstMark, secondMark) => ({
    criteria: [
      { rubricCriterionId: rubric[0].id, finalMark: firstMark },
      { rubricCriterionId: rubric[1].id, finalMark: secondMark },
    ],
  });
  const tooHigh = await teacher.call(`${base}/evaluations/${secondId}/review`, { method: 'PATCH', body: marks('6.01', '4') });
  assert.equal(tooHigh.status, 400);
  const saved = await teacher.call(`${base}/evaluations/${secondId}/review`, { method: 'PATCH', body: marks('5.25', '4') });
  assert.equal(saved.status, 200);
  assert.equal(saved.json.review.totalFinalMarks, '9.25');
  assert.equal((await teacher.call(`${base}/evaluations/${secondId}/review/complete`, { method: 'POST' })).status, 200);
  const partialRelease = await teacher.call(`${base}/results/release`, { method: 'POST' });
  assert.equal(partialRelease.status, 409);
  assert.equal(partialRelease.json.error.code, 'REVIEWS_INCOMPLETE');
  assert.equal((await teacher.call(`${base}/evaluations/${docxId}/review`, { method: 'PATCH', body: marks('3', '2.5') })).status, 200);
  assert.equal((await teacher.call(`${base}/evaluations/${docxId}/review/complete`, { method: 'POST' })).status, 200);
  const reviewedRetry = await teacher.call(retryPath, { method: 'POST' });
  assert.equal(reviewedRetry.status, 409);
  assert.equal(reviewedRetry.json.error.code, 'ALREADY_REVIEWED');

  // --- release and student visibility
  assert.equal((await studentA.call(`${base}/results/release`, { method: 'POST' })).status, 403);
  assert.equal((await otherTeacher.call(`${base}/results/release`, { method: 'POST' })).status, 404);
  const released = await teacher.call(`${base}/results/release`, { method: 'POST' });
  assert.equal(released.status, 200);
  assert.equal(released.json.released, true);

  const resultA = await studentA.call(`${base}/results/me`);
  assert.equal(resultA.status, 200);
  assert.equal(resultA.json.result.totalFinalMarks, '9.25');
  assert.equal(resultA.json.result.totalMaxMarks, '10.50');
  assert.doesNotMatch(JSON.stringify(resultA.json), /suggestedMark|explanation|reviewed|errorCode/i);
  const resultC = await studentC.call(`${base}/results/me`);
  assert.equal(resultC.json.result.submissionStatus, 'no_submission');
  assert.equal(resultC.json.result.totalFinalMarks, '0.00');
  assert.equal((await outsider.call(`${base}/results/me`)).status, 404);
  assert.equal((await otherTeacher.call(`${base}/results`)).status, 404);

  // --- released results are frozen against deadline edits (ASG-01)
  for (const offset of [3600000, -3600000]) {
    const frozen = await teacher.call(base, {
      method: 'PATCH',
      body: { deadline: new Date(Date.now() + offset).toISOString() },
    });
    assert.equal(frozen.status, 409);
    assert.equal(frozen.json.error.code, 'DEADLINE_LOCKED_RESULTS_RELEASED');
  }
  assert.equal((await teacher.call(base, { method: 'PATCH', body: { title: 'S08 essay (final)' } })).status, 200);
  assert.equal((await studentA.call(`${base}/results/me`)).json.result.totalFinalMarks, '9.25');
  const releasedRetry = await teacher.call(retryPath, { method: 'POST' });
  assert.equal(releasedRetry.json.error.code, 'RESULTS_RELEASED');

  // Post-release mark edits replace the visible result (FR-19).
  assert.equal((await teacher.call(`${base}/evaluations/${secondId}/review`, { method: 'PATCH', body: marks('6', '4.5') })).status, 200);
  assert.equal((await studentA.call(`${base}/results/me`)).json.result.totalFinalMarks, '10.50');

  // --- CSV export (FR-21)
  assert.equal((await studentA.call(`${base}/results/export`)).status, 403);
  assert.equal((await otherTeacher.call(`${base}/results/export`)).status, 404);
  const exported = await teacher.call(`${base}/results/export`);
  assert.equal(exported.status, 200);
  assert.match(exported.headers.get('content-type'), /text\/csv/);
  const lines = exported.text.replace(/^﻿/, '').trim().split('\r\n');
  assert.equal(lines[0], '"Assignment title","Student name","Student ID","Final marks","Maximum marks","Submission status"');
  assert.equal(lines.length, 4);
  assert.ok(lines.includes(`"S08 essay (final)","${studentA.email}","${studentA.userId}","10.50","10.50","Submitted"`));
  assert.ok(lines.includes(`"S08 essay (final)","${studentC.email}","${studentC.userId}","0.00","10.50","Not submitted"`));

  // --- the exact reported 500: inconsistent legacy state must not crash
  await database.query(`UPDATE assignments SET deadline = NOW() + INTERVAL '1 hour' WHERE id = $1`, [assignment.id]);
  assert.equal((await upload(studentC, base, 'after-release.pdf', createPdf('after release'))).status, 201);
  const pending = await studentC.call(`${base}/results/me`);
  assert.equal(pending.status, 200);
  assert.equal(pending.json.resultPending, true);
  assert.equal(pending.json.result, null);

  // --- logout ends the real session
  assert.equal((await studentA.call('/api/auth/logout', { method: 'POST' })).status, 204);
  assert.equal((await studentA.call('/api/auth/me')).status, 401);
});

test('S08 deadline is freely editable before submissions and missing work becomes zero automatically', {
  skip: !hasDatabase,
}, async () => {
  const teacher = await registerAndLogin('zero-teacher', 'Teacher');
  const student = await registerAndLogin('zero-student', 'Student');
  const classroom = await teacher.call('/api/classrooms', { method: 'POST', body: { name: 'Zero class' } });
  await student.call('/api/classrooms/join', { method: 'POST', body: { joinCode: classroom.json.classroom.joinCode } });
  const created = await teacher.call(`/api/classrooms/${classroom.json.classroom.id}/assignments`, {
    method: 'POST',
    body: {
      title: 'Nobody submits',
      deadline: new Date(Date.now() + 3600000).toISOString(),
      rubric: [{ name: 'A', maxMark: 0.1 }, { name: 'B', maxMark: 0.2 }],
    },
  });
  assert.equal(created.status, 201);
  assert.equal(created.json.assignment.totalMarks, 0.3, 'totals are exact decimals');
  const base = `/api/classrooms/${classroom.json.classroom.id}/assignments/${created.json.assignment.id}`;

  assert.deepEqual((await student.call(`${base}/results/me`)).json, { released: false });
  const moved = await teacher.call(base, {
    method: 'PATCH',
    body: { deadline: new Date(Date.now() - 60000).toISOString() },
  });
  assert.equal(moved.status, 200, 'no submissions yet, so the deadline may move freely');

  const status = await teacher.call(`${base}/results`);
  assert.equal(status.json.noSubmissions, true);
  assert.equal(status.json.deadlinePassed, true);
  const release = await teacher.call(`${base}/results/release`, { method: 'POST' });
  assert.equal(release.status, 409);
  assert.equal(release.json.error.code, 'NO_SUBMISSIONS');

  const result = await student.call(`${base}/results/me`);
  assert.equal(result.status, 200);
  assert.equal(result.json.released, true);
  assert.equal(result.json.noSubmissions, true);
  assert.equal(result.json.result.submissionStatus, 'no_submission');
  assert.equal(result.json.result.totalFinalMarks, '0.00');
  assert.equal(result.json.result.totalMaxMarks, '0.30');
});

test('S08 login throttling blocks repeated failures without revealing accounts', { skip: !hasDatabase }, async () => {
  const user = await registerAndLogin('throttle', 'Student');
  const unknown = await createClient().call('/api/auth/login', {
    method: 'POST',
    body: { email: `s08-nobody-${suffix}@example.test`, password: PASSWORD },
  });
  const wrong = await createClient().call('/api/auth/login', {
    method: 'POST',
    body: { email: user.email, password: 'wrong-password-0' },
  });
  assert.equal(unknown.status, 401);
  assert.deepEqual(unknown.json, wrong.json, 'unknown and wrong-password responses are identical');

  for (let attempt = 1; attempt < 5; attempt += 1) {
    const response = await createClient().call('/api/auth/login', {
      method: 'POST',
      body: { email: user.email, password: `wrong-password-${attempt}` },
    });
    assert.equal(response.status, 401);
  }
  const blocked = await createClient().call('/api/auth/login', {
    method: 'POST',
    body: { email: user.email, password: PASSWORD },
  });
  assert.equal(blocked.status, 429);
  assert.equal(blocked.json.error.code, 'TOO_MANY_LOGIN_ATTEMPTS');
  assert.ok(Number(blocked.headers.get('retry-after')) > 0);

  const other = await registerAndLogin('throttle-other', 'Student');
  assert.ok(other.userId, 'other accounts from the same address can still sign in');
});

test('S08 production cookies require an explicitly trusted proxy', { skip: !hasDatabase }, () => {
  const script = `
    process.env.NODE_ENV = 'production';
    const app = require('./src/app');
    const database = require('./src/config/database');
    const server = app.listen(0, async () => {
      const base = 'http://127.0.0.1:' + server.address().port;
      const headers = {
        'Content-Type': 'application/json',
        Origin: process.env.FRONTEND_ORIGIN,
        'X-Forwarded-Proto': 'https',
      };
      const credentials = { email: process.env.S08_EMAIL, password: process.env.S08_PASSWORD };
      const response = await fetch(base + '/api/auth/login', {
        method: 'POST', headers, body: JSON.stringify(credentials),
      });
      console.log(JSON.stringify({ status: response.status, cookies: response.headers.getSetCookie() }));
      server.close();
      await database.end();
    });
  `;
  const run = (hops) => JSON.parse(execFileSync(process.execPath, ['-e', script], {
    cwd: path.join(__dirname, '..'),
    env: {
      ...process.env,
      TRUST_PROXY_HOPS: String(hops),
      S08_EMAIL: createdEmails[0],
      S08_PASSWORD: PASSWORD,
    },
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'ignore'],
  }).trim().split('\n').pop());

  const untrusted = run(0);
  assert.equal(untrusted.status, 200);
  assert.deepEqual(untrusted.cookies, [], 'a forwarded header from an untrusted proxy is ignored');

  const trusted = run(1);
  assert.equal(trusted.status, 200);
  assert.equal(trusted.cookies.length, 1);
  assert.match(trusted.cookies[0], /; Secure/);
  assert.match(trusted.cookies[0], /; HttpOnly/);
  assert.match(trusted.cookies[0], /; SameSite=Lax/);
});

// ---------------------------------------------------------------- unit tests

test('retry delays respect Retry-After and back off for rate limits', () => {
  const { retryDelay } = require('../src/workers/evaluationWorker');
  assert.equal(retryDelay(1, { code: 'AI_PROVIDER_UNAVAILABLE' }), 2000);
  assert.equal(retryDelay(2, { code: 'AI_PROVIDER_UNAVAILABLE' }), 4000);
  assert.equal(retryDelay(1, { code: 'AI_RATE_LIMITED' }), 30000);
  assert.equal(retryDelay(2, { code: 'AI_RATE_LIMITED' }), 60000);
  assert.equal(retryDelay(1, { code: 'AI_RATE_LIMITED', retryAfterMs: 45000 }), 45000);
  assert.equal(retryDelay(1, { retryAfterMs: 99999999 }), 600000);
});

test('Gemini adapter reports rate limits with the provider Retry-After value', async () => {
  const { createGeminiAdapter, parseRetryAfter } = require('../src/services/ai/geminiAdapter');
  assert.equal(parseRetryAfter('12'), 12000);
  assert.equal(parseRetryAfter('nonsense'), null);
  assert.equal(parseRetryAfter(null), null);
  const adapter = createGeminiAdapter({
    apiKey: 'test-key',
    fetchImpl: async () => ({
      ok: false,
      status: 429,
      headers: new Headers({ 'Retry-After': '40' }),
    }),
  });
  await assert.rejects(
    () => adapter.evaluate({ submissionText: 'text', rubric: [{ id: '1', name: 'A', description: null, maxMark: 1 }] }),
    (error) => error.code === 'AI_RATE_LIMITED' && error.retryable === true && error.retryAfterMs === 40000,
  );
});

test('prompt states the decimal and maximum rules and precision errors are retryable', () => {
  const { buildEvaluationPrompt } = require('../src/services/ai/promptBuilder');
  const { validateEvaluationOutput } = require('../src/services/ai/outputValidator');
  const rubric = [{ id: '1', name: 'A', description: null, maxMark: 5 }];
  const prompt = buildEvaluationPrompt({ submissionText: 'text', rubric });
  assert.match(prompt.systemInstruction, /at most two decimal places/);
  assert.match(prompt.systemInstruction, /never exceed maxMark/);
  assert.throws(
    () => validateEvaluationOutput({ criteria: [{ criterionId: '1', suggestedMark: 3.333, explanation: 'x' }] }, rubric),
    (error) => error.code === 'AI_INVALID_OUTPUT' && error.retryable === true,
  );
  assert.throws(
    () => validateEvaluationOutput({ criteria: [{ criterionId: '1', suggestedMark: 9, explanation: 'x' }] }, rubric),
    (error) => error.code === 'AI_INVALID_OUTPUT' && error.retryable === false,
  );
});

test('extraction reports a missing parser package as a configuration problem and logs the cause', async () => {
  const {
    createDocumentExtractor,
    verifyExtractionDependencies,
  } = require('../src/services/documentExtractionService');
  const logged = [];
  const missingModule = Object.assign(new Error("Cannot find module 'mammoth'"), { code: 'MODULE_NOT_FOUND' });
  const extract = createDocumentExtractor({
    logger: { error: (message) => logged.push(message) },
    extractDocx: async () => { throw missingModule; },
    extractPdf: async () => { throw new Error('bad xref'); },
  });
  await assert.rejects(
    () => extract({
      buffer: Buffer.from('x'),
      mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      originalFilename: 'a.docx',
    }),
    (error) => error.code === 'EXTRACTION_DEPENDENCY_MISSING',
  );
  await assert.rejects(
    () => extract({ buffer: Buffer.from('x'), mimeType: 'application/pdf', originalFilename: 'a.pdf' }),
    (error) => error.code === 'DOCUMENT_UNREADABLE',
  );
  assert.equal(logged.length, 2);
  assert.match(logged[0], /Cannot find module 'mammoth'/);
  assert.match(logged[1], /bad xref/);

  assert.doesNotThrow(() => verifyExtractionDependencies());
  assert.throws(
    () => verifyExtractionDependencies((name) => {
      if (name === 'mammoth') throw new Error('missing');
      return name;
    }),
    /not installed: mammoth\. Run "npm ci"/,
  );
});

test('CSV cells neutralise spreadsheet formulas and downloads carry UTF-8 filenames', () => {
  const { csvCell } = require('../src/services/resultsService');
  assert.equal(csvCell('=HYPERLINK("http://x")'), '"\'=HYPERLINK(""http://x"")"');
  assert.equal(csvCell('+1'), '"\'+1"');
  assert.equal(csvCell('-1'), '"\'-1"');
  assert.equal(csvCell('@cmd'), '"\'@cmd"');
  assert.equal(csvCell('plain, "quoted"'), '"plain, ""quoted"""');
  assert.equal(csvCell(null), '""');

  const { attachmentDisposition } = require('../src/controllers/submissionController');
  const header = attachmentDisposition('رپورٹ "x".pdf');
  assert.match(header, /^attachment; filename="[\x20-\x7e]+"; filename\*=UTF-8''[\x21-\x7e]+$/);
  assert.ok(header.includes(encodeURIComponent('رپورٹ')));
  assert.ok(!header.slice(header.indexOf('filename*')).includes('"'));
});

test('uploaded filenames reject path separators and control characters', () => {
  const { validateUploadedFile } = require('../src/middleware/uploadValidation');
  const file = (originalname) => ({
    originalname,
    mimetype: 'application/pdf',
    size: 20,
    buffer: Buffer.from('%PDF-1.4 synthetic'),
  });
  assert.equal(validateUploadedFile(file('تقرير.pdf')).extension, 'pdf');
  for (const name of ['../evil.pdf', 'a\\b.pdf', 'bad\u0085name.pdf', 'bad\u0000.pdf']) {
    assert.throws(() => validateUploadedFile(file(name)), (error) => error.statusCode === 400);
  }
});
