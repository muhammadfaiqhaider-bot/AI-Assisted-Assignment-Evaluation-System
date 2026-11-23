export class ApiError extends Error {
  constructor(message, status) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

// FE-04: tell the application when the server no longer recognises the
// session, so the user is returned to the sign-in page.
function notifySessionExpired(path, status) {
  if (status === 401 && !path.startsWith('/api/auth/')) {
    window.dispatchEvent(new Event('auth:expired'));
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
    notifySessionExpired(path, response.status);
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

export async function uploadSubmission(classroomId, assignmentId, file, csrfToken) {
  const formData = new FormData();
  formData.append('file', file);

  const path = `/api/classrooms/${encodeURIComponent(classroomId)}/assignments/${encodeURIComponent(assignmentId)}/submissions`;
  const response = await fetch(path, {
    method: 'POST',
    headers: { 'X-CSRF-Token': csrfToken },
    credentials: 'include',
    body: formData,
  });
  const text = await response.text();
  let payload = null;
  try {
    payload = text ? JSON.parse(text) : null;
  } catch {
    payload = null;
  }
  if (!response.ok) {
    notifySessionExpired(path, response.status);
    throw new ApiError(
      payload?.error?.message || 'The submission could not be uploaded.',
      response.status,
    );
  }
  return payload;
}

export function getMyLatestSubmission(classroomId, assignmentId) {
  return request(
    `/api/classrooms/${encodeURIComponent(classroomId)}/assignments/${encodeURIComponent(assignmentId)}/submissions/me`,
  );
}

export function listAssignmentSubmissions(classroomId, assignmentId) {
  return request(
    `/api/classrooms/${encodeURIComponent(classroomId)}/assignments/${encodeURIComponent(assignmentId)}/submissions`,
  );
}

export function listAssignmentStatuses(classroomId, assignmentId) {
  return request(
    `/api/classrooms/${encodeURIComponent(classroomId)}/assignments/${encodeURIComponent(assignmentId)}/evaluations`,
  );
}

export function getReview(classroomId, assignmentId, submissionId) {
  return request(
    `/api/classrooms/${encodeURIComponent(classroomId)}/assignments/${encodeURIComponent(assignmentId)}/evaluations/${encodeURIComponent(submissionId)}/review`,
  );
}

export function saveReview(classroomId, assignmentId, submissionId, criteria, csrfToken) {
  return request(
    `/api/classrooms/${encodeURIComponent(classroomId)}/assignments/${encodeURIComponent(assignmentId)}/evaluations/${encodeURIComponent(submissionId)}/review`,
    {
      method: 'PATCH',
      body: { criteria },
      csrfToken,
    },
  );
}

export function completeReview(classroomId, assignmentId, submissionId, csrfToken) {
  return request(
    `/api/classrooms/${encodeURIComponent(classroomId)}/assignments/${encodeURIComponent(assignmentId)}/evaluations/${encodeURIComponent(submissionId)}/review/complete`,
    {
      method: 'POST',
      csrfToken,
    },
  );
}

export function getAssignmentResultsStatus(classroomId, assignmentId) {
  return request(
    `/api/classrooms/${encodeURIComponent(classroomId)}/assignments/${encodeURIComponent(assignmentId)}/results`,
  );
}

export function releaseAssignmentResults(classroomId, assignmentId, csrfToken) {
  return request(
    `/api/classrooms/${encodeURIComponent(classroomId)}/assignments/${encodeURIComponent(assignmentId)}/results/release`,
    {
      method: 'POST',
      csrfToken,
    },
  );
}

export function getMyAssignmentResult(classroomId, assignmentId) {
  return request(
    `/api/classrooms/${encodeURIComponent(classroomId)}/assignments/${encodeURIComponent(assignmentId)}/results/me`,
  );
}

async function downloadFile(path, fallbackName) {
  const response = await fetch(path, { credentials: 'include' });
  if (!response.ok) {
    notifySessionExpired(path, response.status);
    const text = await response.text();
    let payload = null;
    try {
      payload = text ? JSON.parse(text) : null;
    } catch {}
    throw new ApiError(
      payload?.error?.message || 'The file could not be downloaded.',
      response.status,
    );
  }

  const blob = await response.blob();
  const disposition = response.headers.get('Content-Disposition') || '';
  const encodedMatch = disposition.match(/filename\*=UTF-8''([^;]+)/i);
  const filenameMatch = disposition.match(/filename="([^"]+)"/);
  let filename = filenameMatch ? filenameMatch[1] : fallbackName;
  if (encodedMatch) {
    try {
      filename = decodeURIComponent(encodedMatch[1]);
    } catch {}
  }
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

export function downloadSubmission(classroomId, assignmentId, submissionId) {
  return downloadFile(
    `/api/classrooms/${encodeURIComponent(classroomId)}/assignments/${encodeURIComponent(assignmentId)}/submissions/${encodeURIComponent(submissionId)}/download`,
    `submission-${submissionId}`,
  );
}

export function downloadSubmissionReceipt(classroomId, assignmentId, submissionId) {
  return downloadFile(
    `/api/classrooms/${encodeURIComponent(classroomId)}/assignments/${encodeURIComponent(assignmentId)}/submissions/${encodeURIComponent(submissionId)}/receipt`,
    `submission-${submissionId}-receipt.txt`,
  );
}

export function listMySubmissionVersions(classroomId, assignmentId) {
  return request(
    `/api/classrooms/${encodeURIComponent(classroomId)}/assignments/${encodeURIComponent(assignmentId)}/submissions/me/versions`,
  );
}

export function retryEvaluation(classroomId, assignmentId, submissionId, csrfToken) {
  return request(
    `/api/classrooms/${encodeURIComponent(classroomId)}/assignments/${encodeURIComponent(assignmentId)}/evaluations/${encodeURIComponent(submissionId)}/retry`,
    { method: 'POST', csrfToken },
  );
}

export function downloadResultsCsv(classroomId, assignmentId) {
  return downloadFile(
    `/api/classrooms/${encodeURIComponent(classroomId)}/assignments/${encodeURIComponent(assignmentId)}/results/export`,
    `assignment-${assignmentId}-results.csv`,
  );
}

export function listRubricTemplates() {
  return request('/api/rubric-templates');
}

export function createRubricTemplate(template, csrfToken) {
  return request('/api/rubric-templates', { method: 'POST', body: template, csrfToken });
}

export function updateRubricTemplate(templateId, template, csrfToken) {
  return request(`/api/rubric-templates/${encodeURIComponent(templateId)}`, {
    method: 'PATCH',
    body: template,
    csrfToken,
  });
}

export function deleteRubricTemplate(templateId, csrfToken) {
  return request(`/api/rubric-templates/${encodeURIComponent(templateId)}`, {
    method: 'DELETE',
    csrfToken,
  });
}
