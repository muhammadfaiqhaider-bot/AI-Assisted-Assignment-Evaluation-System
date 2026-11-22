const assert = require('node:assert/strict');
const { createHash, randomUUID } = require('node:crypto');
const fs = require('node:fs');
const fsPromises = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const HttpError = require('../src/middleware/httpError');
const database = require('../src/config/database');
const evaluationRepository = require('../src/repositories/evaluationRepository');
const submissionRepository = require('../src/repositories/submissionRepository');
const { createPdf } = require('../test-support/s05Fixtures');
const {
  createEvaluationService,
  formatHundredths,
  markToHundredths,
} = require('../src/services/evaluationService');

function createHarness(repositoryOverrides = {}) {
  const repository = {
    async listAssignmentStatuses() {
      return [];
    },
    async getReview() {
      return null;
    },
    async getReviewContext() {
      return {
        rubric: [
          { id: '11', name: 'Accuracy', maxMark: '5.00' },
          { id: '12', name: 'Reasoning', maxMark: '4.00' },
        ],
        status: 'ready_for_review',
      };
    },
    async saveReview() {
      return {
        status: 'ready_for_review',
        finalCriteria: [],
        totalFinalMarks: '7.50',
      };
    },
    async completeReview() {
      return {
        review: {
          submissionId: '105',
          reviewed: true,
          status: 'ready_for_review',
          totalFinalMarks: '7.50',
        },
      };
    },
    ...repositoryOverrides,
  };
  const assignmentRepository = {
    async findById(id) {
      return { id, classroomId: '5' };
    },
  };
  const classroomRepository = {
    async findById(id) {
      return { id, teacherId: '3' };
    },
  };
  const service = createEvaluationService(repository, assignmentRepository, classroomRepository);
  return { repository, service };
}

test('migration 006 is registered and keys final results by submission', () => {
  const migration = fs.readFileSync(
    path.join(__dirname, '..', 'migrations', '006_create_s06_final_results.sql'),
    'utf8',
  );
  const migrateScript = fs.readFileSync(
    path.join(__dirname, '..', 'scripts', 'migrate.js'),
    'utf8',
  );

  assert.match(migration, /submission_id BIGINT PRIMARY KEY/);
  assert.match(migration, /reviewed BOOLEAN NOT NULL DEFAULT FALSE/);
  assert.doesNotMatch(migration, /UNIQUE\s*\(assignment_id,\s*student_id\)/i);
  assert.match(migrateScript, /006_create_s06_final_results\.sql/);
});

test('accepts exact decimal strings and rejects invalid mark representations', () => {
  assert.equal(formatHundredths(markToHundredths('4.50')), '4.50');
  assert.equal(formatHundredths(markToHundredths('3')), '3.00');
  assert.equal(formatHundredths(markToHundredths('0')), '0.00');
  assert.equal(formatHundredths(markToHundredths('0.1')), '0.10');

  for (const value of [4.5, '4.500', ' 4.50', '4.50 ', '', '+4.50', '1e2', 'NaN', 'Infinity']) {
    assert.throws(
      () => markToHundredths(value),
      (error) => error instanceof HttpError
        && error.statusCode === 400
        && error.code === 'INVALID_FINAL_MARK',
    );
  }
});

test('saveReview validates decimal marks, limits and exact rubric coverage', async () => {
  const { service } = createHarness();
  const teacher = { id: '3', role: 'Teacher' };

  await assert.rejects(
    service.saveReview(teacher, '5', '7', '105', {
      criteria: [
        { rubricCriterionId: '11', finalMark: 4.5 },
        { rubricCriterionId: '12', finalMark: '3' },
      ],
    }),
    (error) => error.statusCode === 400 && error.code === 'INVALID_FINAL_MARK',
  );

  await assert.rejects(
    service.saveReview(teacher, '5', '7', '105', {
      criteria: [
        { rubricCriterionId: '11', finalMark: '5.01' },
        { rubricCriterionId: '12', finalMark: '3' },
      ],
    }),
    (error) => error.statusCode === 400 && error.code === 'INVALID_FINAL_MARK',
  );

  await assert.rejects(
    service.saveReview(teacher, '5', '7', '105', {
      criteria: [{ rubricCriterionId: '11', finalMark: '4.50' }],
    }),
    (error) => error.statusCode === 400 && error.code === 'INVALID_REVIEW_CRITERIA',
  );

  const saved = await service.saveReview(teacher, '5', '7', '105', {
    criteria: [
      { rubricCriterionId: '11', finalMark: '4.50' },
      { rubricCriterionId: '12', finalMark: '3' },
    ],
  });
  assert.equal(saved.reviewed, false);
  assert.equal(saved.totalFinalMarks, '7.50');
});

test('completeReview rejects stale submissions and missing saved marks', async () => {
  const stale = createHarness({
    async completeReview() {
      return { type: 'SUBMISSION_SUPERSEDED' };
    },
  });
  await assert.rejects(
    stale.service.completeReview({ id: '3', role: 'Teacher' }, '5', '7', '105'),
    (error) => error.statusCode === 409 && error.code === 'SUBMISSION_SUPERSEDED',
  );

  const incomplete = createHarness({
    async completeReview() {
      return { type: 'REVIEW_INCOMPLETE' };
    },
  });
  await assert.rejects(
    incomplete.service.completeReview({ id: '3', role: 'Teacher' }, '5', '7', '105'),
    (error) => error.statusCode === 409 && error.code === 'REVIEW_INCOMPLETE',
  );

  const unavailable = createHarness({
    async completeReview() {
      return { type: 'REVIEW_NOT_AVAILABLE' };
    },
  });
  await assert.rejects(
    unavailable.service.completeReview({ id: '3', role: 'Teacher' }, '5', '7', '105'),
    (error) => error.statusCode === 409 && error.code === 'REVIEW_NOT_AVAILABLE',
  );
});

test('review ownership rejects other teachers and Students', async () => {
  const { service } = createHarness();

  await assert.rejects(
    service.getReview({ id: '4', role: 'Teacher' }, '5', '7', '105'),
    (error) => error.statusCode === 404 && error.code === 'CLASSROOM_NOT_FOUND',
  );
  await assert.rejects(
    service.getReview({ id: '3', role: 'Student' }, '5', '7', '105'),
    (error) => error.statusCode === 403 && error.code === 'FORBIDDEN',
  );
});

test('PostgreSQL review repository saves, completes, resets, preserves AI data and manually grades attention cases', {
  skip: !process.env.DATABASE_URL,
}, async (t) => {
  const suffix = randomUUID().replace(/-/g, '');
  const root = await fsPromises.mkdtemp(path.join(os.tmpdir(), 's06-review-'));
  const emails = [
    `s06-teacher-${suffix}@example.test`,
    `s06-ready-${suffix}@example.test`,
    `s06-attention-${suffix}@example.test`,
  ];
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const joinCode = [...suffix.slice(0, 10)]
    .map((character) => alphabet[parseInt(character, 16) % alphabet.length])
    .join('');
  let teacherId;
  let readyStudentId;
  let attentionStudentId;
  let classroomId;
  let assignmentId;
  let readySubmissionId;
  let attentionSubmissionId;

  async function createAcceptedSubmission(studentId, label) {
    const buffer = createPdf(label);
    const storageKey = `${randomUUID()}.pdf`;
    const result = await submissionRepository.createAcceptedWithTransaction({
      classroomId,
      assignmentId,
      studentId,
      originalFilename: 'answer.pdf',
      mimeType: 'application/pdf',
      fileSizeBytes: buffer.length,
      sha256: createHash('sha256').update(buffer).digest('hex'),
      storageKey,
      writeFile: async () => {},
      removeFile: async () => {},
    });
    assert.equal(result.type, 'CREATED');
    return result.submission.id;
  }

  t.after(async () => {
    if (assignmentId) {
      await database.query('DELETE FROM final_results WHERE assignment_id = $1', [assignmentId]);
      await database.query(
        'DELETE FROM evaluation_criteria WHERE evaluation_id IN (SELECT id FROM evaluations WHERE assignment_id = $1)',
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
    for (const id of [teacherId, readyStudentId, attentionStudentId]) {
      if (id) {
        await database.query('DELETE FROM users WHERE id = $1', [id]);
      }
    }
    await fsPromises.rm(root, { recursive: true, force: true });
  });

  for (const migrationName of [
    '001_create_s01_tables.sql',
    '002_create_s02_classrooms.sql',
    '003_create_s03_assignments.sql',
    '004_create_s04_submissions.sql',
    '005_create_s05_evaluations.sql',
    '006_create_s06_final_results.sql',
  ]) {
    await database.query(await fsPromises.readFile(
      path.join(__dirname, '..', 'migrations', migrationName),
      'utf8',
    ));
  }

  const teacher = await database.query(
    `INSERT INTO users (email, password_hash, role)
     VALUES ($1, 'test-hash', 'Teacher') RETURNING id`,
    [emails[0]],
  );
  teacherId = String(teacher.rows[0].id);
  const readyStudent = await database.query(
    `INSERT INTO users (email, password_hash, role)
     VALUES ($1, 'test-hash', 'Student') RETURNING id`,
    [emails[1]],
  );
  readyStudentId = String(readyStudent.rows[0].id);
  const attentionStudent = await database.query(
    `INSERT INTO users (email, password_hash, role)
     VALUES ($1, 'test-hash', 'Student') RETURNING id`,
    [emails[2]],
  );
  attentionStudentId = String(attentionStudent.rows[0].id);
  const classroom = await database.query(
    `INSERT INTO classrooms (teacher_id, name, join_code)
     VALUES ($1, $2, $3) RETURNING id`,
    [teacherId, `S06 ${suffix.slice(0, 12)}`, joinCode],
  );
  classroomId = String(classroom.rows[0].id);
  await database.query(
    `INSERT INTO classroom_memberships (classroom_id, student_id)
     VALUES ($1, $2), ($1, $3)`,
    [classroomId, readyStudentId, attentionStudentId],
  );
  const assignment = await database.query(
    `INSERT INTO assignments (classroom_id, title, description, deadline)
     VALUES ($1, $2, 'S06 synthetic review fixture', NOW() + INTERVAL '1 hour')
     RETURNING id`,
    [classroomId, `S06 ${suffix.slice(0, 12)}`],
  );
  assignmentId = String(assignment.rows[0].id);
  const rubric = await database.query(
    `INSERT INTO rubric_criteria (assignment_id, name, description, max_mark, position)
     VALUES ($1, 'Accuracy', 'Correct answer', 5.00, 1),
            ($1, 'Reasoning', 'Clear reasoning', 4.00, 2)
     RETURNING id, name, description, max_mark AS "maxMark", position`,
    [assignmentId],
  );

  readySubmissionId = await createAcceptedSubmission(readyStudentId, 'Ready answer');
  attentionSubmissionId = await createAcceptedSubmission(attentionStudentId, 'Manual answer');
  await database.query(
    `UPDATE submissions SET submitted_at = NOW() - INTERVAL '2 minutes'
     WHERE id IN ($1, $2)`,
    [readySubmissionId, attentionSubmissionId],
  );
  await database.query(
    `UPDATE assignments SET deadline = NOW() - INTERVAL '1 minute' WHERE id = $1`,
    [assignmentId],
  );

  const readyEvaluation = await database.query(
    `UPDATE evaluation_jobs
     SET status = 'ready_for_review', completed_at = NOW(), updated_at = NOW()
     WHERE submission_id = $1
     RETURNING id`,
    [readySubmissionId],
  );
  const evaluation = await database.query(
    `INSERT INTO evaluations (
       job_id, submission_id, assignment_id, total_suggested_marks, provider, model
     )
     VALUES ($1, $2, $3, 7.25, 'mock', 's06-test')
     RETURNING id`,
    [readyEvaluation.rows[0].id, readySubmissionId, assignmentId],
  );
  for (let index = 0; index < rubric.rows.length; index += 1) {
    await database.query(
      `INSERT INTO evaluation_criteria (
         evaluation_id, rubric_criterion_id, criterion_name,
         criterion_description, max_mark, suggested_mark, explanation, position
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
      [
        evaluation.rows[0].id,
        rubric.rows[index].id,
        rubric.rows[index].name,
        rubric.rows[index].description,
        rubric.rows[index].maxMark,
        index === 0 ? '4.25' : '3.00',
        `Synthetic explanation ${index + 1}`,
        index + 1,
      ],
    );
  }
  await database.query(
    `UPDATE evaluation_jobs
     SET status = 'needs_attention',
         last_error_code = 'TEST_FAILURE',
         last_error_message = 'Synthetic test failure.',
         completed_at = NOW(),
         updated_at = NOW()
     WHERE submission_id = $1`,
    [attentionSubmissionId],
  );

  const readyReview = await evaluationRepository.getReview(classroomId, assignmentId, readySubmissionId);
  assert.equal(readyReview.review.suggestions.length, 2, 'ready evaluation returns criterion suggestions');
  assert.equal(readyReview.review.suggestions[0].suggestedMark, '4.25');
  assert.equal(readyReview.review.suggestions[0].explanation, 'Synthetic explanation 1');
  const aiBefore = await database.query(
    `SELECT rubric_criterion_id AS "criterionId", suggested_mark AS "suggestedMark", explanation
     FROM evaluation_criteria WHERE evaluation_id = $1 ORDER BY position`,
    [evaluation.rows[0].id],
  );

  await assert.rejects(
    evaluationRepository.saveReview({
      classroomId,
      assignmentId,
      submissionId: readySubmissionId,
      criteria: [
        { rubricCriterionId: String(rubric.rows[0].id), finalMark: '5.01' },
        { rubricCriterionId: String(rubric.rows[1].id), finalMark: '3' },
      ],
    }),
    (error) => error.statusCode === 409 && error.code === 'REVIEW_CRITERIA_CHANGED',
  );

  const firstSave = await evaluationRepository.saveReview({
    classroomId,
    assignmentId,
    submissionId: readySubmissionId,
    criteria: [
      { rubricCriterionId: String(rubric.rows[0].id), finalMark: '4.50' },
      { rubricCriterionId: String(rubric.rows[1].id), finalMark: '3' },
    ],
  });
  assert.equal(firstSave.totalFinalMarks, '7.50');
  const firstComplete = await evaluationRepository.completeReview(
    classroomId,
    assignmentId,
    readySubmissionId,
  );
  assert.equal(firstComplete.review.reviewed, true);

  const secondSave = await evaluationRepository.saveReview({
    classroomId,
    assignmentId,
    submissionId: readySubmissionId,
    criteria: [
      { rubricCriterionId: String(rubric.rows[0].id), finalMark: '4.00' },
      { rubricCriterionId: String(rubric.rows[1].id), finalMark: '2.50' },
    ],
  });
  assert.equal(secondSave.totalFinalMarks, '6.50');

  const readyResult = await database.query(
    `SELECT fr.reviewed, fr.total_final_marks AS total,
            frc.rubric_criterion_id AS "criterionId",
            frc.final_mark AS "finalMark"
     FROM final_results fr
     JOIN final_result_criteria frc USING (submission_id)
     WHERE fr.submission_id = $1
     ORDER BY frc.position`,
    [readySubmissionId],
  );
  assert.equal(readyResult.rows.length, 2);
  assert.equal(readyResult.rows[0].reviewed, false, 'editing after completion resets reviewed');
  assert.equal(String(readyResult.rows[0].total), '6.50');
  assert.deepEqual(readyResult.rows.map((row) => String(row.finalMark)), ['4.00', '2.50']);
  const parentCount = await database.query(
    'SELECT COUNT(*)::INTEGER AS count FROM final_results WHERE submission_id = $1',
    [readySubmissionId],
  );
  assert.equal(parentCount.rows[0].count, 1, 'repeated saves leave one final_results row');
  const aiAfter = await database.query(
    `SELECT rubric_criterion_id AS "criterionId", suggested_mark AS "suggestedMark", explanation
     FROM evaluation_criteria WHERE evaluation_id = $1 ORDER BY position`,
    [evaluation.rows[0].id],
  );
  assert.deepEqual(aiAfter.rows, aiBefore.rows, 'saving final marks does not alter AI data');

  const manualReview = await evaluationRepository.getReview(
    classroomId,
    assignmentId,
    attentionSubmissionId,
  );
  assert.equal(manualReview.review.status, 'needs_attention');
  assert.deepEqual(manualReview.review.suggestions, []);
  const manualSave = await evaluationRepository.saveReview({
    classroomId,
    assignmentId,
    submissionId: attentionSubmissionId,
    criteria: [
      { rubricCriterionId: String(rubric.rows[0].id), finalMark: '5' },
      { rubricCriterionId: String(rubric.rows[1].id), finalMark: '2.75' },
    ],
  });
  assert.equal(manualSave.status, 'needs_attention');
  assert.equal(manualSave.totalFinalMarks, '7.75');
  const manualComplete = await evaluationRepository.completeReview(
    classroomId,
    assignmentId,
    attentionSubmissionId,
  );
  assert.equal(manualComplete.review.reviewed, true, 'manual grading can complete an attention case');

  await database.query(
    `UPDATE assignments SET deadline = NOW() + INTERVAL '1 hour' WHERE id = $1`,
    [assignmentId],
  );
  const newerSubmissionId = await createAcceptedSubmission(readyStudentId, 'Newer answer');
  await database.query(
    `UPDATE submissions SET submitted_at = NOW() - INTERVAL '30 seconds' WHERE id = $1`,
    [newerSubmissionId],
  );
  await database.query(
    `UPDATE assignments SET deadline = NOW() - INTERVAL '10 seconds' WHERE id = $1`,
    [assignmentId],
  );
  const staleSave = await evaluationRepository.saveReview({
    classroomId,
    assignmentId,
    submissionId: readySubmissionId,
    criteria: [
      { rubricCriterionId: String(rubric.rows[0].id), finalMark: '4.00' },
      { rubricCriterionId: String(rubric.rows[1].id), finalMark: '2.50' },
    ],
  });
  assert.equal(staleSave.type, 'SUBMISSION_SUPERSEDED');
  const staleComplete = await evaluationRepository.completeReview(
    classroomId,
    assignmentId,
    readySubmissionId,
  );
  assert.equal(staleComplete.type, 'SUBMISSION_SUPERSEDED');
});
