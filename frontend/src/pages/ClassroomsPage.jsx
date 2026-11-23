import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import TeacherReview from '../components/TeacherReview.jsx';
import * as api from '../services/api.js';

function parseUtcTimestamp(timestamp) {
  const value = typeof timestamp === 'string' ? timestamp : timestamp.toISOString();
  const hasTimezone = /(?:Z|[+-]\d{2}:\d{2})$/i.test(value);
  return new Date(hasTimezone ? value : `${value}Z`);
}

function toLocalDateTimeInput(timestamp) {
  const date = parseUtcTimestamp(timestamp);
  if (Number.isNaN(date.getTime())) {
    return '';
  }
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 16);
}

function formatLocalDeadline(timestamp) {
  return parseUtcTimestamp(timestamp).toLocaleString();
}

function AssignmentManager({ classroomId, csrfToken, onError }) {
  const [assignments, setAssignments] = useState([]);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [deadline, setDeadline] = useState('');
  const [rubric, setRubric] = useState([{ name: '', description: '', maxMark: '' }]);
  const [isLoading, setIsLoading] = useState(true);

  async function refresh() {
    const result = await api.listAssignments(classroomId);
    setAssignments(result.assignments);
  }

  useEffect(() => {
    let active = true;
    api.listAssignments(classroomId)
      .then(async (result) => {
        const detailedAssignments = await Promise.all(
          result.assignments.map(async (assignment) => {
            const details = await api.getAssignment(classroomId, assignment.id);
            return details.assignment;
          }),
        );
        if (active) {
          setAssignments(detailedAssignments);
        }
      })
      .catch((error) => onError(error.message))
      .finally(() => {
        if (active) {
          setIsLoading(false);
        }
      });
    return () => {
      active = false;
    };
  }, [classroomId]);

  function updateCriterion(index, field, value) {
    setRubric((current) => current.map((criterion, criterionIndex) => (
      criterionIndex === index ? { ...criterion, [field]: value } : criterion
    )));
  }

  async function handleCreate(event) {
    event.preventDefault();
    onError('');
    try {
      await api.createAssignment(classroomId, {
        title,
        description,
        deadline: new Date(deadline).toISOString(),
        rubric: rubric.map((criterion) => ({
          name: criterion.name,
          description: criterion.description,
          maxMark: Number(criterion.maxMark),
        })),
      }, csrfToken);
      setTitle('');
      setDescription('');
      setDeadline('');
      setRubric([{ name: '', description: '', maxMark: '' }]);
      await refresh();
    } catch (error) {
      onError(error.message);
    }
  }

  return (
    <div className="assignment-manager">
      <h3>Assignments</h3>
      <form className="assignment-create-form" onSubmit={handleCreate}>
        <label htmlFor={`assignment-title-${classroomId}`}>Title</label>
        <input
          id={`assignment-title-${classroomId}`}
          value={title}
          maxLength={200}
          onChange={(event) => setTitle(event.target.value)}
          required
        />
        <label htmlFor={`assignment-description-${classroomId}`}>Description</label>
        <textarea
          id={`assignment-description-${classroomId}`}
          value={description}
          maxLength={5000}
          onChange={(event) => setDescription(event.target.value)}
        />
        <label htmlFor={`assignment-deadline-${classroomId}`}>Deadline</label>
        <input
          id={`assignment-deadline-${classroomId}`}
          type="datetime-local"
          value={deadline}
          onChange={(event) => setDeadline(event.target.value)}
          required
        />
        <h4>Rubric</h4>
        {rubric.map((criterion, index) => (
          <div className="rubric-row" key={index}>
            <input
              aria-label={`Criterion ${index + 1} name`}
              value={criterion.name}
              maxLength={100}
              placeholder="Criterion name"
              onChange={(event) => updateCriterion(index, 'name', event.target.value)}
              required
            />
            <input
              aria-label={`Criterion ${index + 1} description`}
              value={criterion.description}
              maxLength={2000}
              placeholder="Description"
              onChange={(event) => updateCriterion(index, 'description', event.target.value)}
            />
            <input
              aria-label={`Criterion ${index + 1} maximum mark`}
              type="number"
              min="0"
              max="999999.99"
              step="0.01"
              value={criterion.maxMark}
              onChange={(event) => updateCriterion(index, 'maxMark', event.target.value)}
              required
            />
            {rubric.length > 1 && (
              <button
                className="text-button"
                type="button"
                onClick={() => setRubric((current) => current.filter((_, itemIndex) => itemIndex !== index))}
              >
                Remove
              </button>
            )}
          </div>
        ))}
        <button
          className="button button-secondary"
          type="button"
          onClick={() => setRubric((current) => [...current, { name: '', description: '', maxMark: '' }])}
        >
          Add criterion
        </button>
        <button className="button" type="submit">Create assignment</button>
      </form>
      {isLoading ? (
        <p className="muted">Loading assignments...</p>
      ) : assignments.map((assignment) => (
        <AssignmentRow
          key={assignment.id}
          classroomId={classroomId}
          assignment={assignment}
          csrfToken={csrfToken}
          onRefresh={refresh}
          onError={onError}
        />
      ))}
    </div>
  );
}

function AssignmentRow({ classroomId, assignment, csrfToken, onRefresh, onError }) {
  const [details, setDetails] = useState(null);
  const [title, setTitle] = useState(assignment.title);
  const [description, setDescription] = useState(assignment.description || '');
  const [deadline, setDeadline] = useState('');
  const [rubric, setRubric] = useState([]);

  useEffect(() => {
    let active = true;
    api.getAssignment(classroomId, assignment.id)
      .then((result) => {
        if (!active) return;
        setDetails(result.assignment);
        setTitle(result.assignment.title);
        setDescription(result.assignment.description || '');
        setDeadline(toLocalDateTimeInput(result.assignment.deadline));
        setRubric(result.assignment.rubric.map((criterion) => ({
          name: criterion.name,
          description: criterion.description || '',
          maxMark: String(criterion.maxMark),
        })));
      })
      .catch((error) => onError(error.message));
    return () => { active = false; };
  }, [classroomId, assignment.id]);

  async function saveDetails(event) {
    event.preventDefault();
    onError('');
    try {
      await api.updateAssignment(classroomId, assignment.id, {
        title,
        description,
        deadline: new Date(deadline).toISOString(),
      }, csrfToken);
      await onRefresh();
    } catch (error) {
      onError(error.message);
    }
  }

  async function replaceRubric(event) {
    event.preventDefault();
    onError('');
    try {
      await api.updateAssignment(classroomId, assignment.id, {
        rubric: rubric.map((criterion) => ({
          name: criterion.name,
          description: criterion.description,
          maxMark: Number(criterion.maxMark),
        })),
      }, csrfToken);
      await onRefresh();
    } catch (error) {
      onError(error.message);
    }
  }

  return (
    <article className="assignment-card">
      <h4>{assignment.title}</h4>
      <p className="muted">Total marks: {assignment.totalMarks}</p>
      {details && (
        <>
          <form onSubmit={saveDetails}>
            <label htmlFor={`edit-title-${assignment.id}`}>Title</label>
            <input
              id={`edit-title-${assignment.id}`}
              value={title}
              maxLength={200}
              onChange={(event) => setTitle(event.target.value)}
              required
            />
            <label htmlFor={`edit-description-${assignment.id}`}>Description</label>
            <textarea
              id={`edit-description-${assignment.id}`}
              value={description}
              maxLength={5000}
              onChange={(event) => setDescription(event.target.value)}
            />
            <label htmlFor={`edit-deadline-${assignment.id}`}>Deadline</label>
            <input
              id={`edit-deadline-${assignment.id}`}
              type="datetime-local"
              value={deadline}
              onChange={(event) => setDeadline(event.target.value)}
              required
            />
            <button className="button button-secondary" type="submit">Save details</button>
          </form>
          {details.rubricLockedAt ? (
            <p className="muted">Rubric locked; submissions have begun.</p>
          ) : (
            <form onSubmit={replaceRubric}>
              <h5>Replace rubric</h5>
              {rubric.map((criterion, index) => (
                <div className="rubric-row" key={index}>
                  <input
                    aria-label={`Edit criterion ${index + 1} name`}
                    value={criterion.name}
                    maxLength={100}
                    onChange={(event) => setRubric((current) => current.map((item, itemIndex) => (
                      itemIndex === index ? { ...item, name: event.target.value } : item
                    )))}
                    required
                  />
                  <input
                    aria-label={`Edit criterion ${index + 1} description`}
                    value={criterion.description}
                    maxLength={2000}
                    onChange={(event) => setRubric((current) => current.map((item, itemIndex) => (
                      itemIndex === index ? { ...item, description: event.target.value } : item
                    )))}
                  />
                  <input
                    aria-label={`Edit criterion ${index + 1} maximum mark`}
                    type="number"
                    min="0"
                    max="999999.99"
                    step="0.01"
                    value={criterion.maxMark}
                    onChange={(event) => setRubric((current) => current.map((item, itemIndex) => (
                      itemIndex === index ? { ...item, maxMark: event.target.value } : item
                    )))}
                    required
                  />
                  <button
                    className="text-button"
                    type="button"
                    disabled={rubric.length === 1}
                    onClick={() => setRubric((current) => current.filter((_, itemIndex) => itemIndex !== index))}
                  >
                    Remove
                  </button>
                </div>
              ))}
              <button
                className="button button-secondary"
                type="button"
                onClick={() => setRubric((current) => [...current, { name: '', description: '', maxMark: '' }])}
              >
                Add criterion
              </button>
              <button className="button" type="submit">Replace rubric</button>
            </form>
          )}
        </>
      )}
      <TeacherSubmissionsPanel
        classroomId={classroomId}
        assignmentId={assignment.id}
      />
      {details && (
        <TeacherReview
          classroomId={classroomId}
          assignmentId={assignment.id}
          csrfToken={csrfToken}
          rubric={details.rubric}
        />
      )}
    </article>
  );
}

function SubmissionPanel({ classroomId, assignmentId, csrfToken, deadline }) {
  const [file, setFile] = useState(null);
  const [submission, setSubmission] = useState(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [isUploading, setIsUploading] = useState(false);

  useEffect(() => {
    let active = true;
    api.getMyLatestSubmission(classroomId, assignmentId)
      .then((result) => {
        if (active) setSubmission(result.submission);
      })
      .catch((loadError) => {
        if (active) setError(loadError.message);
      });
    return () => { active = false; };
  }, [classroomId, assignmentId]);

  async function handleSubmit(event) {
    event.preventDefault();
    setError('');
    setNotice('');
    if (!file) {
      setError('Select a PDF, DOC or DOCX file.');
      return;
    }
    setIsUploading(true);
    try {
      const result = await api.uploadSubmission(
        classroomId,
        assignmentId,
        file,
        csrfToken,
      );
      setSubmission(result.submission);
      setFile(null);
      setNotice('Submission uploaded successfully.');
    } catch (uploadError) {
      setError(uploadError.message);
    } finally {
      setIsUploading(false);
    }
  }

  async function downloadReceipt() {
    if (!submission) return;
    try {
      await api.downloadSubmissionReceipt(classroomId, assignmentId, submission.id);
    } catch (downloadError) {
      setError(downloadError.message);
    }
  }

  const deadlinePassed = new Date(deadline).getTime() <= Date.now();

  return (
    <div className="submission-panel">
      <h5>Submission</h5>
      {submission && (
        <p className="muted">
          Latest: {submission.originalFilename} ({submission.fileSizeBytes} bytes)
          {' '}at {parseUtcTimestamp(submission.submittedAt).toLocaleString()}
        </p>
      )}
      {deadlinePassed ? (
        <p className="form-error">The submission deadline has passed.</p>
      ) : (
        <form onSubmit={handleSubmit}>
          <label htmlFor={`submission-file-${assignmentId}`}>Choose PDF, DOC or DOCX</label>
          <input
            id={`submission-file-${assignmentId}`}
            type="file"
            accept=".pdf,.doc,.docx,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
            onChange={(event) => setFile(event.target.files?.[0] || null)}
          />
          {file && (
            <p className="muted">
              Selected: {file.name} ({file.size} bytes)
            </p>
          )}
          <button className="button" type="submit" disabled={isUploading}>
            {isUploading ? 'Uploading...' : submission ? 'Resubmit file' : 'Submit file'}
          </button>
        </form>
      )}
      {submission && (
        <button className="text-button" type="button" onClick={downloadReceipt}>
          Download receipt
        </button>
      )}
      {error && <p className="form-error" role="alert">{error}</p>}
      {notice && <p className="form-success" role="status">{notice}</p>}
    </div>
  );
}

function TeacherSubmissionsPanel({ classroomId, assignmentId }) {
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    api.listAssignmentSubmissions(classroomId, assignmentId)
      .then((value) => {
        if (active) setResult(value);
      })
      .catch((loadError) => {
        if (active) setError(loadError.message);
      });
    return () => { active = false; };
  }, [classroomId, assignmentId]);

  async function handleDownload(submissionId) {
    try {
      await api.downloadSubmission(classroomId, assignmentId, submissionId);
    } catch (downloadError) {
      setError(downloadError.message);
    }
  }

  return (
    <div className="submission-panel">
      <h5>Submissions</h5>
      {error && <p className="form-error" role="alert">{error}</p>}
      {result ? (
        <ul className="member-list">
          {result.students.map((student) => (
            <li key={student.studentId}>
              <span>
                {student.email} — {student.submitted ? 'Submitted' : 'Not submitted'}
                {student.submission && (
                  <> at {parseUtcTimestamp(student.submission.submittedAt).toLocaleString()}</>
                )}
              </span>
              {student.submission && (
                <button
                  className="text-button"
                  type="button"
                  onClick={() => handleDownload(student.submission.id)}
                >
                  Download
                </button>
              )}
            </li>
          ))}
        </ul>
      ) : (
        <p className="muted">Loading submissions...</p>
      )}
    </div>
  );
}

function StudentAssignments({ classroomId, csrfToken }) {
  const [assignments, setAssignments] = useState([]);
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    let active = true;
    api.listAssignments(classroomId)
      .then(async (result) => {
        const detailedAssignments = await Promise.all(result.assignments.map(async (assignment) => {
          const details = await api.getAssignment(classroomId, assignment.id);
          return { ...assignment, ...details.assignment };
        }));
        if (active) {
          setAssignments(detailedAssignments);
        }
      })
      .catch((loadError) => {
        if (active) {
          setError(loadError.message);
        }
      })
      .finally(() => {
        if (active) {
          setIsLoading(false);
        }
      });

    return () => {
      active = false;
    };
  }, [classroomId]);

  return (
    <section className="assignment-manager">
      <h3>Assignments</h3>
      {error && <p className="form-error" role="alert">{error}</p>}
      {isLoading ? (
        <p className="muted">Loading assignments...</p>
      ) : assignments.length ? (
        assignments.map((assignment) => (
          <article className="assignment-card" key={assignment.id}>
            <h4>{assignment.title}</h4>
            <p>{assignment.description || 'No description provided.'}</p>
            <p className="muted">
              Deadline: {formatLocalDeadline(assignment.deadline)}
            </p>
            <p className="muted">Total marks: {assignment.totalMarks}</p>
            <h5>Rubric</h5>
            {assignment.rubric && assignment.rubric.length ? (
              <ul className="rubric-list">
                {assignment.rubric.map((criterion) => (
                  <li key={criterion.id}>
                    <strong>{criterion.name}</strong>
                    {criterion.description && <span> — {criterion.description}</span>}
                    <span> (Maximum: {criterion.maxMark})</span>
                  </li>
                ))}
              </ul>
            ) : Number(assignment.totalMarks) > 0 ? (
              <p className="muted">Rubric details could not be loaded.</p>
            ) : (
              <p className="muted">No rubric criteria.</p>
            )}
            <SubmissionPanel
              classroomId={classroomId}
              assignmentId={assignment.id}
              csrfToken={csrfToken}
              deadline={assignment.deadline}
            />
            <StudentResultPanel
              classroomId={classroomId}
              assignmentId={assignment.id}
            />
          </article>
        ))
      ) : (
        <p className="muted">No assignments have been created for this classroom.</p>
      )}
    </section>
  );
}

function StudentResultPanel({ classroomId, assignmentId }) {
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    api.getMyAssignmentResult(classroomId, assignmentId)
      .then((value) => {
        if (active) {
          setResult(value);
          setError('');
        }
      })
      .catch((loadError) => {
        if (active) {
          setError(loadError.message);
        }
      });
    return () => {
      active = false;
    };
  }, [classroomId, assignmentId]);

  return (
    <section className="submission-panel" aria-label="Final result">
      <h5>Final result</h5>
      {error ? (
        <p className="form-error" role="alert">{error}</p>
      ) : !result ? (
        <p className="muted">Loading final result...</p>
      ) : !result.released ? (
        <p className="muted">Final results have not been released.</p>
      ) : result.result.submissionStatus === 'no_submission' ? (
        <p className="muted" role="status">
          No submission was received. Final mark: {result.result.totalFinalMarks}
          {' / '}{result.result.totalMaxMarks}.
        </p>
      ) : (
        <>
          <p className="review-total">
            Final mark: <strong>{result.result.totalFinalMarks}</strong>
            {' / '}{result.result.totalMaxMarks}
          </p>
          <ul className="rubric-list">
            {result.result.criteria.map((criterion) => (
              <li key={criterion.rubricCriterionId}>
                <strong>{criterion.name}</strong>
                <span> — {criterion.finalMark} / {criterion.maxMark}</span>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}

function ClassroomCard({ classroom, role, csrfToken, onRefresh, onError, onNotice }) {
  const [details, setDetails] = useState(classroom);
  const [name, setName] = useState(classroom.name);
  const [isLoading, setIsLoading] = useState(role === 'Teacher');

  async function loadDetails() {
    if (role !== 'Teacher') {
      return;
    }

    setIsLoading(true);
    try {
      const result = await api.getClassroom(classroom.id);
      setDetails(result.classroom);
      setName(result.classroom.name);
    } catch (error) {
      onError(error.message);
    } finally {
      setIsLoading(false);
    }
  }

  useEffect(() => {
    loadDetails();
  }, [classroom.id, role]);

  async function perform(action, message) {
    onError('');
    try {
      await action();
      await onRefresh();
      await loadDetails();
      if (message) {
        onNotice(message);
      }
    } catch (error) {
      onError(error.message);
    }
  }

  async function handleRename(event) {
    event.preventDefault();
    await perform(
      () => api.renameClassroom(classroom.id, { name }, csrfToken),
      'Classroom name updated.',
    );
  }

  async function handleRegenerateCode() {
    if (!window.confirm('Regenerate this code? The existing code will stop working.')) {
      return;
    }

    await perform(
      () => api.regenerateClassroomCode(classroom.id, csrfToken),
      'Classroom code regenerated.',
    );
  }

  async function handleRemove(studentId) {
    if (!window.confirm('Remove this student from the classroom?')) {
      return;
    }

    await perform(
      () => api.removeClassroomMember(classroom.id, studentId, csrfToken),
      'Student removed from the classroom.',
    );
  }

  async function handleLeave() {
    if (!window.confirm('Leave this classroom? Your academic records will be retained.')) {
      return;
    }

    await perform(
      () => api.leaveClassroom(classroom.id, csrfToken),
      'You left the classroom.',
    );
  }

  return (
    <article className="classroom-card">
      {role === 'Teacher' ? (
        <>
          <form className="classroom-name-form" onSubmit={handleRename}>
            <label htmlFor={`classroom-name-${classroom.id}`}>Classroom name</label>
            <input
              id={`classroom-name-${classroom.id}`}
              value={name}
              maxLength={100}
              onChange={(event) => setName(event.target.value)}
              required
            />
            <button className="button button-secondary" type="submit">Save name</button>
          </form>
          <p className="classroom-code">
            Join code <strong>{details.joinCode}</strong>
          </p>
          <p className="muted">{details.memberCount || 0} students</p>
          <div className="classroom-actions">
            <button className="button button-secondary" type="button" onClick={handleRegenerateCode}>
              Regenerate code
            </button>
          </div>
          <h3>Students</h3>
          {isLoading ? (
            <p className="muted">Loading students...</p>
          ) : details.members && details.members.length ? (
            <ul className="member-list">
              {details.members.map((member) => (
                <li key={member.id}>
                  <span>{member.email}</span>
                  <button
                    className="text-button"
                    type="button"
                    onClick={() => handleRemove(member.id)}
                  >
                    Remove
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="muted">No students have joined yet.</p>
          )}
          <AssignmentManager
            classroomId={classroom.id}
            csrfToken={csrfToken}
            onError={onError}
          />
        </>
      ) : (
        <>
          <h2>{classroom.name}</h2>
          <p className="muted">Teacher: {classroom.teacherEmail}</p>
          <button className="button button-secondary" type="button" onClick={handleLeave}>
            Leave classroom
          </button>
          <StudentAssignments classroomId={classroom.id} csrfToken={csrfToken} />
        </>
      )}
    </article>
  );
}

export default function ClassroomsPage() {
  const { user, csrfToken } = useAuth();
  const isTeacher = user.role === 'Teacher';
  const [classrooms, setClassrooms] = useState([]);
  const [classroomName, setClassroomName] = useState('');
  const [joinCode, setJoinCode] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function refreshClassrooms() {
    const result = await api.listClassrooms();
    setClassrooms(result.classrooms);
  }

  useEffect(() => {
    let active = true;

    api.listClassrooms()
      .then((result) => {
        if (active) {
          setClassrooms(result.classrooms);
        }
      })
      .catch((loadError) => {
        if (active) {
          setError(loadError.message);
        }
      })
      .finally(() => {
        if (active) {
          setIsLoading(false);
        }
      });

    return () => {
      active = false;
    };
  }, []);

  async function handleCreate(event) {
    event.preventDefault();
    setError('');
    setNotice('');
    setIsSubmitting(true);

    try {
      const result = await api.createClassroom({ name: classroomName }, csrfToken);
      setClassroomName('');
      setNotice(`Classroom created. Share join code ${result.classroom.joinCode} with your students.`);
      await refreshClassrooms();
    } catch (createError) {
      setError(createError.message);
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleJoin(event) {
    event.preventDefault();
    setError('');
    setNotice('');
    setIsSubmitting(true);

    try {
      const result = await api.joinClassroom({ joinCode }, csrfToken);
      setJoinCode('');
      setNotice(`Joined ${result.classroom.name}.`);
      await refreshClassrooms();
    } catch (joinError) {
      setError(joinError.message);
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <main className="classrooms-page">
      <header className="page-header">
        <div>
          <p className="eyebrow">{user.role} workspace</p>
          <h1>Classrooms</h1>
        </div>
        <Link to={`/${isTeacher ? 'teacher' : 'student'}`}>Back to dashboard</Link>
      </header>

      {error && <p className="form-error" role="alert">{error}</p>}
      {notice && <p className="form-success" role="status">{notice}</p>}

      {isTeacher ? (
        <section className="classroom-panel">
          <h2>Create a classroom</h2>
          <form className="classroom-create-form" onSubmit={handleCreate}>
            <label htmlFor="new-classroom-name">Classroom name</label>
            <input
              id="new-classroom-name"
              value={classroomName}
              maxLength={100}
              onChange={(event) => setClassroomName(event.target.value)}
              placeholder="e.g. Biology 101"
              required
            />
            <button className="button" type="submit" disabled={isSubmitting}>
              {isSubmitting ? 'Creating...' : 'Create classroom'}
            </button>
          </form>
        </section>
      ) : (
        <section className="classroom-panel">
          <h2>Join a classroom</h2>
          <form className="classroom-create-form" onSubmit={handleJoin}>
            <label htmlFor="classroom-join-code">Classroom code</label>
            <input
              id="classroom-join-code"
              value={joinCode}
              maxLength={10}
              onChange={(event) => setJoinCode(event.target.value.toUpperCase())}
              autoComplete="off"
              required
            />
            <button className="button" type="submit" disabled={isSubmitting}>
              {isSubmitting ? 'Joining...' : 'Join classroom'}
            </button>
          </form>
        </section>
      )}

      <section className="classroom-panel">
        <h2>{isTeacher ? 'Your classrooms' : 'Joined classrooms'}</h2>
        {isLoading ? (
          <p className="muted">Loading classrooms...</p>
        ) : classrooms.length ? (
          <div className="classroom-grid">
            {classrooms.map((classroom) => (
              <ClassroomCard
                key={classroom.id}
                classroom={classroom}
                role={user.role}
                csrfToken={csrfToken}
                onRefresh={refreshClassrooms}
                onError={setError}
                onNotice={setNotice}
              />
            ))}
          </div>
        ) : (
          <p className="muted">{isTeacher ? 'No classrooms created yet.' : 'You have not joined any classrooms yet.'}</p>
        )}
      </section>
    </main>
  );
}
