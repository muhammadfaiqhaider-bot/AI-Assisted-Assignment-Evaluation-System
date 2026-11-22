const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const express = require('express');

const {
  validateUploadedFile,
  validateDoc,
  validatePdf,
  validateDocx,
  MAX_FILE_SIZE,
} = require('../src/middleware/uploadValidation');

function pdfBuffer() {
  return Buffer.from('%PDF-1.7\n1 0 obj\n<<>>\nendobj\n%%EOF');
}

function docBuffer() {
  return Buffer.from([
    0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1,
  ]);
}

function dosTimeDate() {
  return { time: 0, date: 0x21 };
}

function crc32(buffer) {
  let crc = 0xffffffff;
  for (const byte of buffer) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit += 1) {
      crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0);
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function createZipEntry(name, content) {
  const nameBuffer = Buffer.from(name, 'utf8');
  const contentBuffer = Buffer.from(content);
  const header = Buffer.alloc(30);
  header.writeUInt32LE(0x04034b50, 0);
  header.writeUInt16LE(20, 4);
  header.writeUInt16LE(0, 6);
  header.writeUInt16LE(0, 8);
  header.writeUInt32LE(0, 12);
  header.writeUInt32LE(0, 16);
  header.writeUInt32LE(contentBuffer.length, 18);
  header.writeUInt32LE(contentBuffer.length, 22);
  header.writeUInt16LE(nameBuffer.length, 26);
  header.writeUInt16LE(0, 28);
  return { header, nameBuffer, contentBuffer };
}

function docxBuffer() {
  const values = [
    {
      name: '[Content_Types].xml',
      content: '<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Override ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>',
    },
    {
      name: 'word/document.xml',
      content: '<?xml version="1.0"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"></w:document>',
    },
  ];

  const localChunks = [];
  const centralChunks = [];
  let localOffset = 0;

  for (const value of values) {
    const nameBuffer = Buffer.from(value.name, 'utf8');
    const contentBuffer = Buffer.from(value.content);
    const localHeader = Buffer.alloc(30);
    localHeader.writeUInt32LE(0x04034b50, 0);
    localHeader.writeUInt16LE(20, 4);
    localHeader.writeUInt16LE(0, 6);
    localHeader.writeUInt16LE(0, 8);
    localHeader.writeUInt32LE(crc32(contentBuffer), 14);
    localHeader.writeUInt32LE(contentBuffer.length, 18);
    localHeader.writeUInt32LE(contentBuffer.length, 22);
    localHeader.writeUInt16LE(nameBuffer.length, 26);
    localHeader.writeUInt16LE(0, 28);

    localChunks.push(localHeader, nameBuffer, contentBuffer);

    const centralHeader = Buffer.alloc(46);
    centralHeader.writeUInt32LE(0x02014b50, 0);
    centralHeader.writeUInt16LE(20, 4);
    centralHeader.writeUInt16LE(20, 6);
    centralHeader.writeUInt16LE(0, 8);
    centralHeader.writeUInt16LE(0, 10);
    centralHeader.writeUInt32LE(crc32(contentBuffer), 16);
    centralHeader.writeUInt32LE(contentBuffer.length, 20);
    centralHeader.writeUInt32LE(contentBuffer.length, 24);
    centralHeader.writeUInt16LE(nameBuffer.length, 28);
    centralHeader.writeUInt16LE(0, 30);
    centralHeader.writeUInt16LE(0, 32);
    centralHeader.writeUInt16LE(0, 34);
    centralHeader.writeUInt16LE(0, 36);
    centralHeader.writeUInt32LE(0, 38);
    centralHeader.writeUInt32LE(localOffset, 42);
    centralChunks.push(centralHeader, nameBuffer);

    localOffset += localHeader.length + nameBuffer.length + contentBuffer.length;
  }

  const localData = Buffer.concat(localChunks);
  const centralData = Buffer.concat(centralChunks);
  const centralOffset = localData.length;
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(values.length, 8);
  eocd.writeUInt16LE(values.length, 10);
  eocd.writeUInt32LE(centralData.length, 12);
  eocd.writeUInt32LE(centralOffset, 16);
  eocd.writeUInt16LE(0, 20);

  return Buffer.concat([localData, centralData, eocd]);
}

test('accepts a valid PDF upload and returns the PDF MIME type', () => {
  const result = validateUploadedFile({
    originalname: 'assignment.pdf',
    mimetype: 'application/pdf',
    size: pdfBuffer().length,
    buffer: pdfBuffer(),
  });
  assert.equal(result.extension, 'pdf');
  assert.equal(result.mimeType, 'application/pdf');
});

test('accepts a valid DOC signature', () => {
  assert.equal(validateDoc(docBuffer()), true);
  assert.equal(validatePdf(pdfBuffer()), true);
});

test('accepts a bounded valid DOCX package signature', () => {
  assert.equal(validateDocx(docxBuffer()), true);
});

test('rejects MIME mismatch', () => {
  assert.throws(
    () => validateUploadedFile({
      originalname: 'assignment.pdf',
      mimetype: 'text/plain',
      size: pdfBuffer().length,
      buffer: pdfBuffer(),
    }),
    (error) => error.statusCode === 400 && error.code === 'MIME_TYPE_MISMATCH',
  );
});

test('rejects empty files', () => {
  assert.throws(
    () => validateUploadedFile({
      originalname: 'assignment.pdf',
      mimetype: 'application/pdf',
      size: 0,
      buffer: Buffer.alloc(0),
    }),
    (error) => error.statusCode === 400 && error.code === 'EMPTY_FILE',
  );
});

test('rejects files larger than 10 MB', () => {
  assert.throws(
    () => validateUploadedFile({
      originalname: 'assignment.pdf',
      mimetype: 'application/pdf',
      size: MAX_FILE_SIZE + 1,
      buffer: Buffer.alloc(1024),
    }),
    (error) => error.statusCode === 400 && error.code === 'FILE_TOO_LARGE',
  );
});

test('rejects unsafe original filenames', () => {
  assert.throws(
    () => validateUploadedFile({
      originalname: '../assignment.pdf',
      mimetype: 'application/pdf',
      size: pdfBuffer().length,
      buffer: pdfBuffer(),
    }),
    (error) => error.statusCode === 400 && error.code === 'INVALID_REQUEST',
  );
});

test('rejects unsupported extensions', () => {
  assert.throws(
    () => validateUploadedFile({
      originalname: 'assignment.txt',
      mimetype: 'text/plain',
      size: 10,
      buffer: Buffer.from('not-a-submission'),
    }),
    (error) => error.statusCode === 400 && error.code === 'UNSUPPORTED_FILE_TYPE',
  );
});

test('PostgreSQL submission migration and repository integration', {
  skip: !process.env.DATABASE_URL,
}, async (t) => {
  const database = require('../src/config/database');

  for (const name of [
    '001_create_s01_tables.sql',
    '002_create_s02_classrooms.sql',
    '003_create_s03_assignments.sql',
    '004_create_s04_submissions.sql',
    '005_create_s05_evaluations.sql',
  ]) {
    await database.query(fs.readFileSync(
      path.join(__dirname, '..', 'migrations', name),
      'utf8',
    ));
  }

  const suffix = `${Date.now()}-${process.pid}`;
  const joinCode = `S4${String(Date.now()).slice(-8).split('').map((digit) =>
    '23456789'[Number(digit) % 8],
  ).join('')}`;

  let teacherId;
  let studentId;
  let classroomId;
  let assignmentId;

  t.after(async () => {
    if (assignmentId) {
      await database.query(
        `DELETE FROM evaluation_criteria
         WHERE evaluation_id IN (
           SELECT id FROM evaluations WHERE assignment_id = $1
         )`,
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
    if (studentId) {
      await database.query('DELETE FROM users WHERE id = $1', [studentId]);
    }
    if (teacherId) {
      await database.query('DELETE FROM users WHERE id = $1', [teacherId]);
    }
  });

  const teacher = await database.query(
    `INSERT INTO users (email, password_hash, role)
     VALUES ($1, 'test-only', 'Teacher')
     RETURNING id`,
    [`s04-teacher-${suffix}@example.test`],
  );
  teacherId = teacher.rows[0].id;

  const student = await database.query(
    `INSERT INTO users (email, password_hash, role)
     VALUES ($1, 'test-only', 'Student')
     RETURNING id`,
    [`s04-student-${suffix}@example.test`],
  );
  studentId = student.rows[0].id;

  const classroom = await database.query(
    `INSERT INTO classrooms (teacher_id, name, join_code)
     VALUES ($1, $2, $3)
     RETURNING id`,
    [teacherId, `S04 ${suffix}`, joinCode],
  );
  classroomId = classroom.rows[0].id;

  const storageSuffix = suffix.replace(/[^A-Za-z0-9_-]/g, '');
  await database.query(
    `INSERT INTO classroom_memberships (classroom_id, student_id)
     VALUES ($1, $2)`,
    [classroomId, studentId],
  );

  const assignment = await database.query(
    `INSERT INTO assignments (classroom_id, title, deadline)
     VALUES ($1, $2, NOW() + INTERVAL '1 day')
     RETURNING id`,
    [classroomId, `S04 Assignment ${suffix}`],
  );
  assignmentId = assignment.rows[0].id;

  await database.query(
    `INSERT INTO rubric_criteria
       (assignment_id, name, description, max_mark, position)
     VALUES ($1, 'Implementation', 'Valid implementation', 100, 1)`,
    [assignmentId],
  );

  const first = await database.query(
    `INSERT INTO submissions (
       assignment_id, student_id, original_filename,
       mime_type, file_size_bytes, sha256,
       storage_key, status
     )
     VALUES ($1, $2, 'first.pdf', 'application/pdf', 100,
             'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
             $3, 'accepted')
     RETURNING id`,
    [assignmentId, studentId, `s04-${storageSuffix}.pdf`],
  );
  assert.ok(first.rows[0].id);

  await database.query(
    `UPDATE submissions SET status = 'superseded'
     WHERE id = $1`,
    [first.rows[0].id],
  );

  const second = await database.query(
    `INSERT INTO submissions (
       assignment_id, student_id, original_filename,
       mime_type, file_size_bytes, sha256,
       storage_key, status
     )
     VALUES ($1, $2, 'second.pdf', 'application/pdf', 100,
             'bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb',
             $3, 'accepted')
     RETURNING id`,
    [assignmentId, studentId, `s04-second-${storageSuffix}.pdf`],
  );
  assert.ok(second.rows[0].id);

  await assert.rejects(
    database.query(
      `INSERT INTO submissions (
         assignment_id, student_id, original_filename,
         mime_type, file_size_bytes, sha256,
         storage_key, status
       )
       VALUES ($1, $2, 'third.pdf', 'application/pdf', 100,
               'cccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccc',
               $3, 'accepted')`,
      [assignmentId, studentId, `s04-third-${storageSuffix}.pdf`],
    ),
  );

  const storageRoot = path.join(
    __dirname,
    '..',
    'private',
    `test-${suffix}`,
  );
  process.env.SUBMISSION_STORAGE_DIR = storageRoot;
  process.env.SUBMISSION_ORPHAN_GRACE_HOURS = '24';

  const classroomRepository = require('../src/repositories/classroomRepository');
  const assignmentRepository = require('../src/repositories/assignmentRepository');
  const submissionRepository = require('../src/repositories/submissionRepository');
  const { createSubmissionService } = require('../src/services/submissionService');
  const createSubmissionController = require('../src/controllers/submissionController');
  const createSubmissionRouter = require('../src/routes/submissionRoutes');
  const HttpError = require('../src/middleware/httpError');
  const errorHandler = require('../src/middleware/errorHandler');

  const trustedOrigin = 'http://localhost:5173';
  const csrfToken = 'a'.repeat(64);
  const sessions = new Map([
    ['teacher-session', {
      userId: String(teacherId),
      role: 'Teacher',
      csrfToken,
    }],
    ['student-session', {
      userId: String(studentId),
      role: 'Student',
      csrfToken,
    }],
    ['other-teacher-session', {
      userId: '999999',
      role: 'Teacher',
      csrfToken,
    }],
    ['other-student-session', {
      userId: '999998',
      role: 'Student',
      csrfToken,
    }],
  ]);
  const realUsers = new Map([
    [String(teacherId), { id: String(teacherId), email: `s04-teacher-${suffix}@example.test`, role: 'Teacher' }],
    [String(studentId), { id: String(studentId), email: `s04-student-${suffix}@example.test`, role: 'Student' }],
    ['999999', { id: '999999', email: 'other-teacher@example.test', role: 'Teacher' }],
    ['999998', { id: '999998', email: 'other-student@example.test', role: 'Student' }],
  ]);

  const service = createSubmissionService(
    submissionRepository,
    assignmentRepository,
    classroomRepository,
  );
  const controller = createSubmissionController(service);
  const app = express();
  app.use(express.json());
  app.use((req, res, next) => {
    req.session = sessions.get(req.get('X-Test-Session')) || {};
    next();
  });
  app.use('/api/classrooms', createSubmissionRouter(
    controller,
    {
      async findById(id) {
        return realUsers.get(String(id)) || null;
      },
    },
    trustedOrigin,
  ));
  app.use((req, res, next) => {
    next(new HttpError(404, 'NOT_FOUND', 'The requested resource was not found.'));
  });
  app.use(errorHandler);

  const server = app.listen(0);
  await new Promise((resolve, reject) => {
    server.once('listening', resolve);
    server.once('error', reject);
  });
  const baseUrl = `http://127.0.0.1:${server.address().port}`;

  t.after(() => new Promise((resolve, reject) => {
    server.close((error) => (error ? reject(error) : resolve()));
  }));
  t.after(async () => {
    await fs.promises.rm(storageRoot, { recursive: true, force: true });
  });

  async function upload(session, filename, mimeType, body) {
    const form = new FormData();
    form.append('file', new Blob([body], { type: mimeType }), filename);
    return fetch(
      `${baseUrl}/api/classrooms/${classroomId}/assignments/${assignmentId}/submissions`,
      {
        method: 'POST',
        headers: {
          'X-Test-Session': session,
          Origin: trustedOrigin,
          'X-CSRF-Token': csrfToken,
        },
        body: form,
      },
    );
  }

  const oversized = await upload(
    'student-session',
    'oversized.pdf',
    'application/pdf',
    Buffer.alloc(10 * 1024 * 1024 + 1, 0),
  );
  assert.equal(oversized.status, 413);

  const invalid = await upload(
    'student-session',
    'assignment.txt',
    'text/plain',
    'not a submission',
  );
  assert.equal(invalid.status, 400);

  const lockedBefore = await database.query(
    'SELECT rubric_locked_at FROM assignments WHERE id = $1',
    [assignmentId],
  );
  assert.equal(lockedBefore.rows[0].rubric_locked_at, null);

  const firstUpload = await upload(
    'student-session',
    'first-real.pdf',
    'application/pdf',
    pdfBuffer(),
  );
  assert.equal(firstUpload.status, 201);
  const firstUploadBody = await firstUpload.json();
  assert.equal(firstUploadBody.submission.assignmentId, String(assignmentId));
  assert.equal('storageKey' in firstUploadBody.submission, false);
  assert.equal('sha256' in firstUploadBody.submission, false);
  assert.equal('studentId' in firstUploadBody.submission, false);
  assert.equal('createdAt' in firstUploadBody.submission, false);

  const lockedAfter = await database.query(
    'SELECT rubric_locked_at FROM assignments WHERE id = $1',
    [assignmentId],
  );
  assert.ok(lockedAfter.rows[0].rubric_locked_at);

  const invalidResubmission = await upload(
    'student-session',
    'invalid.txt',
    'text/plain',
    'invalid',
  );
  assert.equal(invalidResubmission.status, 400);
  const acceptedAfterInvalid = await database.query(
    `SELECT id, status
     FROM submissions
     WHERE assignment_id = $1
       AND student_id = $2
       AND status = 'accepted'`,
    [assignmentId, studentId],
  );
  assert.equal(acceptedAfterInvalid.rows.length, 1);
  assert.equal(acceptedAfterInvalid.rows[0].id, firstUploadBody.submission.id);

  const latestResponse = await fetch(
    `${baseUrl}/api/classrooms/${classroomId}/assignments/${assignmentId}/submissions/me`,
    { headers: { 'X-Test-Session': 'student-session' } },
  );
  assert.equal(latestResponse.status, 200);
  const latestBody = await latestResponse.json();
  assert.equal(latestBody.submission.id, firstUploadBody.submission.id);

  const resubmission = await upload(
    'student-session',
    'second-real.pdf',
    'application/pdf',
    pdfBuffer(),
  );
  assert.equal(resubmission.status, 201);
  const resubmissionBody = await resubmission.json();
  assert.notEqual(resubmissionBody.submission.id, firstUploadBody.submission.id);

  const previousStatus = await database.query(
    'SELECT status FROM submissions WHERE id = $1',
    [firstUploadBody.submission.id],
  );
  assert.equal(previousStatus.rows[0].status, 'superseded');

  const supersededDownload = await fetch(
    `${baseUrl}/api/classrooms/${classroomId}/assignments/${assignmentId}/submissions/${firstUploadBody.submission.id}/download`,
    { headers: { 'X-Test-Session': 'student-session' } },
  );
  assert.equal(supersededDownload.status, 404);

  const teacherRoster = await fetch(
    `${baseUrl}/api/classrooms/${classroomId}/assignments/${assignmentId}/submissions`,
    { headers: { 'X-Test-Session': 'teacher-session' } },
  );
  assert.equal(teacherRoster.status, 200);
  const rosterBody = await teacherRoster.json();
  assert.equal(rosterBody.students.some((studentRow) => studentRow.submitted), true);

  const teacherDownload = await fetch(
    `${baseUrl}/api/classrooms/${classroomId}/assignments/${assignmentId}/submissions/${resubmissionBody.submission.id}/download`,
    { headers: { 'X-Test-Session': 'teacher-session' } },
  );
  assert.equal(teacherDownload.status, 200);

  const studentDownload = await fetch(
    `${baseUrl}/api/classrooms/${classroomId}/assignments/${assignmentId}/submissions/${resubmissionBody.submission.id}/download`,
    { headers: { 'X-Test-Session': 'student-session' } },
  );
  assert.equal(studentDownload.status, 200);

  const unauthorizedTeacherDownload = await fetch(
    `${baseUrl}/api/classrooms/${classroomId}/assignments/${assignmentId}/submissions/${resubmissionBody.submission.id}/download`,
    { headers: { 'X-Test-Session': 'other-teacher-session' } },
  );
  assert.equal(unauthorizedTeacherDownload.status, 404);

  const unauthorizedStudentDownload = await fetch(
    `${baseUrl}/api/classrooms/${classroomId}/assignments/${assignmentId}/submissions/${resubmissionBody.submission.id}/download`,
    { headers: { 'X-Test-Session': 'other-student-session' } },
  );
  assert.equal(unauthorizedStudentDownload.status, 404);

  const receiptBeforeMissing = await fetch(
    `${baseUrl}/api/classrooms/${classroomId}/assignments/${assignmentId}/submissions/${resubmissionBody.submission.id}/receipt`,
    { headers: { 'X-Test-Session': 'student-session' } },
  );
  assert.equal(receiptBeforeMissing.status, 200);

  const latestStorage = await database.query(
    'SELECT storage_key FROM submissions WHERE id = $1',
    [resubmissionBody.submission.id],
  );
  const latestFile = path.join(storageRoot, latestStorage.rows[0].storage_key);
  await fs.promises.rm(latestFile, { force: true });

  const receiptAfterMissing = await fetch(
    `${baseUrl}/api/classrooms/${classroomId}/assignments/${assignmentId}/submissions/${resubmissionBody.submission.id}/receipt`,
    { headers: { 'X-Test-Session': 'student-session' } },
  );
  assert.equal(receiptAfterMissing.status, 200);

  const missingDownload = await fetch(
    `${baseUrl}/api/classrooms/${classroomId}/assignments/${assignmentId}/submissions/${resubmissionBody.submission.id}/download`,
    { headers: { 'X-Test-Session': 'student-session' } },
  );
  assert.equal(missingDownload.status, 410);

  await database.query(
    'UPDATE assignments SET deadline = NOW() - INTERVAL \'1 minute\' WHERE id = $1',
    [assignmentId],
  );
  const deadlineLatest = await fetch(
    `${baseUrl}/api/classrooms/${classroomId}/assignments/${assignmentId}/submissions/me`,
    { headers: { 'X-Test-Session': 'student-session' } },
  );
  assert.equal(deadlineLatest.status, 200);
  assert.equal((await deadlineLatest.json()).submission, null);

  const deadlineRoster = await fetch(
    `${baseUrl}/api/classrooms/${classroomId}/assignments/${assignmentId}/submissions`,
    { headers: { 'X-Test-Session': 'teacher-session' } },
  );
  assert.equal(deadlineRoster.status, 200);
  const deadlineRosterBody = await deadlineRoster.json();
  assert.equal(
    deadlineRosterBody.students.some((studentRow) => studentRow.submitted),
    false,
  );

  const lateUpload = await upload(
    'student-session',
    'late.pdf',
    'application/pdf',
    pdfBuffer(),
  );
  assert.equal(lateUpload.status, 400);
  assert.equal((await lateUpload.json()).error.code, 'ASSIGNMENT_DEADLINE_PASSED');

  const teacherUpload = await upload(
    'teacher-session',
    'teacher.pdf',
    'application/pdf',
    pdfBuffer(),
  );
  assert.equal(teacherUpload.status, 403);

  await database.query(
    'DELETE FROM classroom_memberships WHERE classroom_id = $1 AND student_id = $2',
    [classroomId, studentId],
  );
  const outsideMemberUpload = await upload(
    'student-session',
    'outside.pdf',
    'application/pdf',
    pdfBuffer(),
  );
  assert.equal(outsideMemberUpload.status, 404);
});
