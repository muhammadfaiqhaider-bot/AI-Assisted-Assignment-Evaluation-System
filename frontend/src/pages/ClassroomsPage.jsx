import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import * as api from '../services/api.js';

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
        </>
      ) : (
        <>
          <h2>{classroom.name}</h2>
          <p className="muted">Teacher: {classroom.teacherEmail}</p>
          <button className="button button-secondary" type="button" onClick={handleLeave}>
            Leave classroom
          </button>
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
