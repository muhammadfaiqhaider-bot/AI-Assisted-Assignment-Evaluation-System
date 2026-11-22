const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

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
  const entries = [
    createZipEntry(
      '[Content_Types].xml',
      '<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Override ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>',
    ),
    createZipEntry(
      'word/document.xml',
      '<?xml version="1.0"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"></w:document>',
    ),
  ];

  const chunks = [];
  entries.forEach((entry) => {
    chunks.push(entry.header, entry.nameBuffer, entry.contentBuffer);
  });
  return Buffer.concat(chunks);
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
});
