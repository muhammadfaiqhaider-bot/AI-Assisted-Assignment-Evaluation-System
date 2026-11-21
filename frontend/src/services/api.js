export class ApiError extends Error {
  constructor(message, status) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

async function request(path, { method = 'GET', body, csrfToken } = {}) {
  const headers = { Accept: 'application/json' };

  if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }

  if (csrfToken) {
    headers['X-CSRF-Token'] = csrfToken;
  }

  const response = await fetch(path, {
    method,
    headers,
    credentials: 'include',
    body: body === undefined ? undefined : JSON.stringify(body),
  });

  if (response.status === 204) {
    return null;
  }

  const responseText = await response.text();
  let payload = null;

  if (responseText) {
    try {
      payload = JSON.parse(responseText);
    } catch {
      throw new Error('The server returned an invalid response.');
    }
  }

  if (!response.ok) {
    const message = payload && payload.error && payload.error.message
      ? payload.error.message
      : 'The request could not be completed.';
    throw new ApiError(message, response.status);
  }

  return payload;
}

export function register(credentials) {
  return request('/api/auth/register', { method: 'POST', body: credentials });
}

export function login(credentials) {
  return request('/api/auth/login', { method: 'POST', body: credentials });
}

export function getCurrentUser() {
  return request('/api/auth/me');
}

export function logout(csrfToken) {
  return request('/api/auth/logout', { method: 'POST', csrfToken });
}

export function listClassrooms() {
  return request('/api/classrooms');
}

export function getClassroom(classroomId) {
  return request(`/api/classrooms/${encodeURIComponent(classroomId)}`);
}

export function createClassroom(classroom, csrfToken) {
  return request('/api/classrooms', { method: 'POST', body: classroom, csrfToken });
}

export function joinClassroom(payload, csrfToken) {
  return request('/api/classrooms/join', { method: 'POST', body: payload, csrfToken });
}

export function renameClassroom(classroomId, payload, csrfToken) {
  return request(`/api/classrooms/${encodeURIComponent(classroomId)}`, {
    method: 'PATCH',
    body: payload,
    csrfToken,
  });
}

export function regenerateClassroomCode(classroomId, csrfToken) {
  return request(`/api/classrooms/${encodeURIComponent(classroomId)}/join-code`, {
    method: 'POST',
    csrfToken,
  });
}

export function removeClassroomMember(classroomId, studentId, csrfToken) {
  return request(
    `/api/classrooms/${encodeURIComponent(classroomId)}/members/${encodeURIComponent(studentId)}`,
    { method: 'DELETE', csrfToken },
  );
}

export function leaveClassroom(classroomId, csrfToken) {
  return request(`/api/classrooms/${encodeURIComponent(classroomId)}/membership`, {
    method: 'DELETE',
    csrfToken,
  });
}

export function listAssignments(classroomId) {
  return request(`/api/classrooms/${encodeURIComponent(classroomId)}/assignments`);
}

export function createAssignment(classroomId, assignment, csrfToken) {
  return request(`/api/classrooms/${encodeURIComponent(classroomId)}/assignments`, {
    method: 'POST',
    body: assignment,
    csrfToken,
  });
}

export function getAssignment(classroomId, assignmentId) {
  return request(
    `/api/classrooms/${encodeURIComponent(classroomId)}/assignments/${encodeURIComponent(assignmentId)}`,
  );
}

export function updateAssignment(classroomId, assignmentId, payload, csrfToken) {
  return request(
    `/api/classrooms/${encodeURIComponent(classroomId)}/assignments/${encodeURIComponent(assignmentId)}`,
    { method: 'PATCH', body: payload, csrfToken },
  );
}
