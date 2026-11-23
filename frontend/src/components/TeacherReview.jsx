import { useEffect, useRef, useState } from 'react';
import * as api from '../services/api.js';

const STATUS_LABELS = {
  no_submission: 'Not submitted',
  queued: 'In progress',
  processing: 'In progress',
  ready_for_review: 'Ready for teacher review',
  needs_attention: 'Error / Needs attention',
};

function toHundredths(value) {
  if (typeof value !== 'string' || !/^\d+(?:\.\d{1,2})?$/.test(value)) {
    return null;
  }
  const [whole, fraction = ''] = value.split('.');
  return (BigInt(whole) * 100n) + BigInt(fraction.padEnd(2, '0'));
}

function isValidMark(value, maximum) {
  const mark = toHundredths(value);
  const maxMark = toHundredths(String(maximum));
  return mark !== null && maxMark !== null && mark <= maxMark;
}

function getMarkError(value, maximum) {
  if (value === '') {
    return 'Enter a final mark.';
  }
  if (toHundredths(value) === null) {
    return 'Enter a non-negative decimal with at most two decimal places.';
  }
  if (!isValidMark(value, maximum)) {
    return `Mark cannot exceed ${String(maximum)}.`;
  }
  return '';
}

function getFinalMarkInputs(rubric, review) {
  const savedMarks = new Map(
    (review.finalCriteria || []).map((criterion) => [
      String(criterion.rubricCriterionId),
      String(criterion.finalMark),
    ]),
  );
  return Object.fromEntries(rubric.map((criterion) => [
    String(criterion.id),
    savedMarks.get(String(criterion.id)) || '',
  ]));
}

// FR-14: evaluation only starts after the deadline, so a queued job before
// then is "Not started".
function getStatusLabel(status, deadlinePassed) {
  if (status === 'queued' && !deadlinePassed) {
    return 'Not started';
  }
  return STATUS_LABELS[status] || 'Unknown status';
}

export default function TeacherReview({
  classroomId,
  assignmentId,
  csrfToken,
  rubric,
}) {
  const [isRetrying, setIsRetrying] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [roster, setRoster] = useState(null);
  const [releaseStatus, setReleaseStatus] = useState(null);
  const [isLoadingRoster, setIsLoadingRoster] = useState(true);
  const [rosterError, setRosterError] = useState('');
  const [releaseError, setReleaseError] = useState('');
  const [releaseMessage, setReleaseMessage] = useState('');
  const [isReleasing, setIsReleasing] = useState(false);
  const [selectedStudent, setSelectedStudent] = useState(null);
  const [review, setReview] = useState(null);
  const [markInputs, setMarkInputs] = useState({});
  const [isLoadingReview, setIsLoadingReview] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [isCompleting, setIsCompleting] = useState(false);
  const [reviewError, setReviewError] = useState('');
  const [actionMessage, setActionMessage] = useState('');
  const loadSequence = useRef(0);

  async function refreshRoster() {
    try {
      const [rosterResult, resultsStatus] = await Promise.all([
        api.listAssignmentStatuses(classroomId, assignmentId),
        api.getAssignmentResultsStatus(classroomId, assignmentId),
      ]);
      setRoster(rosterResult);
      setReleaseStatus(resultsStatus);
      setRosterError('');
      setReleaseError('');
    } catch (error) {
      setRosterError(error.message);
    } finally {
      setIsLoadingRoster(false);
    }
  }

  useEffect(() => {
    let active = true;
    setIsLoadingRoster(true);
    api.listAssignmentStatuses(classroomId, assignmentId)
      .then((result) => {
        if (active) {
          setRoster(result);
          setRosterError('');
        }
      })
      .catch((error) => {
        if (active) {
          setRosterError(error.message);
        }
      })
      .finally(() => {
        if (active) {
          setIsLoadingRoster(false);
        }
      });
    api.getAssignmentResultsStatus(classroomId, assignmentId)
      .then((result) => {
        if (active) {
          setReleaseStatus(result);
          setReleaseError('');
        }
      })
      .catch((error) => {
        if (active) {
          setReleaseError(error.message);
        }
      });
    return () => {
      active = false;
      loadSequence.current += 1;
    };
  }, [classroomId, assignmentId]);

  // FE-02: keep the roster current while evaluations are still running.
  const hasWorkInProgress = (roster?.students || []).some((student) => (
    ['queued', 'processing'].includes(student.status)
  ));
  useEffect(() => {
    if (!hasWorkInProgress || !releaseStatus?.deadlinePassed) {
      return undefined;
    }
    const timer = setInterval(() => { refreshRoster(); }, 15000);
    return () => clearInterval(timer);
  }, [hasWorkInProgress, releaseStatus?.deadlinePassed, classroomId, assignmentId]);

  async function retryAiEvaluation() {
    setReviewError('');
    setActionMessage('');
    setIsRetrying(true);
    try {
      await api.retryEvaluation(
        classroomId,
        assignmentId,
        selectedStudent.submissionId,
        csrfToken,
      );
      loadSequence.current += 1;
      setSelectedStudent(null);
      setReview(null);
      setMarkInputs({});
      await refreshRoster();
    } catch (error) {
      setReviewError(error.message);
    } finally {
      setIsRetrying(false);
    }
  }

  async function exportCsv() {
    setReleaseError('');
    setIsExporting(true);
    try {
      await api.downloadResultsCsv(classroomId, assignmentId);
    } catch (error) {
      setReleaseError(error.message);
    } finally {
      setIsExporting(false);
    }
  }

  async function releaseResults() {
    setReleaseError('');
    setReleaseMessage('');
    if (!window.confirm('Release final results to students? They will be able to see their marks.')) {
      return;
    }

    setIsReleasing(true);
    try {
      const result = await api.releaseAssignmentResults(
        classroomId,
        assignmentId,
        csrfToken,
      );
      setReleaseStatus(result);
      setReleaseMessage('Final results have been released to students.');
      await refreshRoster();
    } catch (error) {
      setReleaseError(error.message);
    } finally {
      setIsReleasing(false);
    }
  }

  async function selectStudent(student) {
    if (selectedStudent?.submissionId === student.submissionId) {
      loadSequence.current += 1;
      setSelectedStudent(null);
      setReview(null);
      setMarkInputs({});
      setReviewError('');
      setActionMessage('');
      return;
    }

    const requestSequence = loadSequence.current + 1;
    loadSequence.current = requestSequence;
    setSelectedStudent(student);
    setReview(null);
    setMarkInputs({});
    setReviewError('');
    setActionMessage('');
    setIsLoadingReview(true);
    try {
      const result = await api.getReview(classroomId, assignmentId, student.submissionId);
      if (loadSequence.current !== requestSequence) {
        return;
      }
      setReview(result.review);
      setMarkInputs(getFinalMarkInputs(rubric, result.review));
    } catch (error) {
      if (loadSequence.current === requestSequence) {
        setReviewError(error.message);
      }
    } finally {
      if (loadSequence.current === requestSequence) {
        setIsLoadingReview(false);
      }
    }
  }

  function updateMark(criterionId, value) {
    setMarkInputs((current) => ({ ...current, [criterionId]: value }));
    setReviewError('');
    setActionMessage('');
  }

  function applySuggestion(criterionId, suggestedMark) {
    setMarkInputs((current) => ({ ...current, [criterionId]: String(suggestedMark) }));
    setActionMessage('Suggestion added to the form only. Click Save marks to persist it.');
    setReviewError('');
  }

  function applyAllSuggestions() {
    const suggestions = new Map(
      (review.suggestions || []).map((criterion) => [
        String(criterion.rubricCriterionId),
        String(criterion.suggestedMark),
      ]),
    );
    setMarkInputs((current) => {
      const next = { ...current };
      for (const criterion of rubric) {
        const criterionId = String(criterion.id);
        const suggestion = suggestions.get(criterionId);
        if (suggestion !== undefined) {
          next[criterionId] = suggestion;
        }
      }
      return next;
    });
    setActionMessage('AI suggestions added to the form only. Click Save marks to persist them.');
    setReviewError('');
  }

  async function saveMarks(event) {
    event.preventDefault();
    setReviewError('');
    setActionMessage('');
    const criteria = rubric.map((criterion) => ({
      rubricCriterionId: String(criterion.id),
      finalMark: markInputs[String(criterion.id)] ?? '',
    }));
    if (criteria.some((criterion, index) => (
      getMarkError(criterion.finalMark, rubric[index].maxMark)
    ))) {
      setReviewError('Correct the highlighted marks. Nothing was saved.');
      return;
    }

    setIsSaving(true);
    try {
      const result = await api.saveReview(
        classroomId,
        assignmentId,
        selectedStudent.submissionId,
        criteria,
        csrfToken,
      );
      setReview((current) => ({ ...current, ...result.review }));
      setMarkInputs(getFinalMarkInputs(rubric, result.review));
      setActionMessage(review.reviewed
        ? 'Marks changed after completion. Mark as reviewed again to complete this review.'
        : 'Marks saved. They are not marked as reviewed until you click Mark as reviewed.');
      await refreshRoster();
    } catch (error) {
      setReviewError(error.message);
    } finally {
      setIsSaving(false);
    }
  }

  async function completeReview() {
    setReviewError('');
    setActionMessage('');
    setIsCompleting(true);
    try {
      const result = await api.completeReview(
        classroomId,
        assignmentId,
        selectedStudent.submissionId,
        csrfToken,
      );
      setReview((current) => ({ ...current, ...result.review }));
      setActionMessage('Review marked as reviewed.');
      await refreshRoster();
    } catch (error) {
      setReviewError(error.message);
    } finally {
      setIsCompleting(false);
    }
  }

  const savedMarks = new Map(
    (review?.finalCriteria || []).map((criterion) => [
      String(criterion.rubricCriterionId),
      String(criterion.finalMark),
    ]),
  );
  const isDirty = rubric.some((criterion) => (
    (markInputs[String(criterion.id)] ?? '')
    !== (savedMarks.get(String(criterion.id)) ?? '')
  ));
  const savedCriterionIds = new Set(savedMarks.keys());
  const hasSavedAllCriteria = rubric.length > 0
    && savedCriterionIds.size === rubric.length
    && rubric.every((criterion) => savedCriterionIds.has(String(criterion.id)));
  const canSave = Boolean(review)
    && rubric.length > 0
    && rubric.every((criterion) => (
      !getMarkError(markInputs[String(criterion.id)] ?? '', criterion.maxMark)
    ));
  const canComplete = Boolean(review)
    && !review.reviewed
    && hasSavedAllCriteria
    && !isDirty;
  const isReadyReview = review?.status === 'ready_for_review';
  const suggestionsById = new Map(
    (review?.suggestions || []).map((criterion) => [
      String(criterion.rubricCriterionId),
      criterion,
    ]),
  );

  const students = roster?.students || [];
  const hasSubmissions = students.some((student) => student.submissionId !== null);

  return (
    <section className="review-section" aria-label="Teacher review">
      <h5>Teacher review</h5>
      <section className="results-release" aria-label="Final results release">
        <h6>Final results</h6>
        {releaseError && <p className="form-error" role="alert">{releaseError}</p>}
        {releaseMessage && <p className="form-success" role="status">{releaseMessage}</p>}
        {!releaseStatus ? (
          <p className="muted">Loading release status...</p>
        ) : releaseStatus.released ? (
          <>
            <p className="review-all-complete" role="status">
              Results released{releaseStatus.releasedAt
                ? ` on ${new Date(releaseStatus.releasedAt).toLocaleString()}`
                : ''}.
            </p>
            <p className="muted">
              Saved changes appear the next time students load or refresh their results.
            </p>
            <button
              className="button button-secondary"
              type="button"
              onClick={exportCsv}
              disabled={isExporting}
            >
              {isExporting ? 'Preparing CSV...' : 'Export results (CSV)'}
            </button>
          </>
        ) : releaseStatus.noSubmissions ? (
          <p className="muted" role="status">
            No submissions were received. No result confirmation is required.
            {releaseStatus.deadlinePassed
              ? ' Students now see a mark of zero for this assignment.'
              : ' Students will see a mark of zero once the deadline passes.'}
          </p>
        ) : releaseStatus.allSubmittedReviewed
          && releaseStatus.deadlinePassed
          && releaseStatus.rubricLocked ? (
            <button
              className="button"
              type="button"
              onClick={releaseResults}
              disabled={isReleasing}
            >
              {isReleasing ? 'Releasing...' : 'Confirm and release results'}
            </button>
          ) : (
            <p className="review-all-pending" role="status">
              {releaseStatus.reviewedCount} of {releaseStatus.submittedCount} submitted students reviewed.
              {!releaseStatus.deadlinePassed && ' Results can be released after the deadline.'}
              {!releaseStatus.rubricLocked && ' The rubric must be locked first.'}
            </p>
          )}
      </section>
      {rosterError && (
        <p className="form-error" role="alert"><strong>Error:</strong> {rosterError}</p>
      )}
      {isLoadingRoster ? (
        <p className="muted">Loading evaluation roster...</p>
      ) : roster ? (
        <>
          <p
            className={roster.allSubmittedReviewed ? 'review-all-complete' : 'review-all-pending'}
            role="status"
          >
            {!hasSubmissions
              ? 'No submissions to review.'
              : roster.allSubmittedReviewed
                ? 'All submitted students reviewed.'
                : 'Review pending for submitted students.'}
            {' '}
            <button className="text-button" type="button" onClick={refreshRoster}>
              Refresh
            </button>
          </p>
          <div className="review-table-wrap">
            <table className="review-roster-table">
              <thead>
                <tr>
                  <th scope="col">Student</th>
                  <th scope="col">Status</th>
                  <th scope="col">Review</th>
                  <th scope="col">Action</th>
                </tr>
              </thead>
              <tbody>
                {students.map((student) => {
                  const canReview = ['ready_for_review', 'needs_attention'].includes(student.status);
                  const isSelected = selectedStudent?.submissionId === student.submissionId;
                  return (
                    <tr key={student.studentId}>
                      <td>
                        <span>{student.email}</span>
                        {student.errorMessage && (
                          <span className="review-row-error">{student.errorMessage}</span>
                        )}
                      </td>
                      <td>
                        <span className={`review-status review-status-${student.status}`}>
                          {getStatusLabel(student.status, releaseStatus?.deadlinePassed)}
                        </span>
                      </td>
                      <td>
                        {student.submissionId ? (
                          <span className={`review-badge ${student.reviewed ? 'review-badge-done' : 'review-badge-pending'}`}>
                            {student.reviewed ? 'Reviewed' : 'Pending'}
                          </span>
                        ) : (
                          <span className="review-no-submission">—</span>
                        )}
                      </td>
                      <td>
                        {student.submissionId && (
                          <button
                            className="button button-secondary review-action"
                            type="button"
                            disabled={!canReview}
                            onClick={() => selectStudent(student)}
                          >
                            {isSelected ? 'Close review' : canReview ? 'Review' : 'Not available'}
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      ) : null}

      {selectedStudent && (
        <section className="review-panel" aria-label={`Review for ${selectedStudent.email}`}>
          <h6>Review for {selectedStudent.email}</h6>
          {isLoadingReview ? (
            <p className="muted">Loading review...</p>
          ) : review ? (
            <>
              {review.status === 'needs_attention' && (
                <div className="review-manual-note">
                  <strong>Error / Needs attention</strong>
                  <p>
                    Manual grading mode. No AI suggestions are available for this evaluation.
                  </p>
                  {review.errorMessage && <p>{review.errorMessage}</p>}
                  {!review.reviewed && !releaseStatus?.released && (
                    <button
                      className="button button-secondary"
                      type="button"
                      onClick={retryAiEvaluation}
                      disabled={isRetrying || isSaving || isCompleting}
                    >
                      {isRetrying ? 'Queuing...' : 'Retry AI evaluation'}
                    </button>
                  )}
                </div>
              )}
              {isReadyReview && (
                <div className="review-ai-note">
                  AI suggestions are advisory. Using a suggestion fills the form only; nothing
                  is saved until you click Save marks.
                  <button
                    className="button button-secondary review-use-all"
                    type="button"
                    onClick={applyAllSuggestions}
                  >
                    Use all AI suggestions
                  </button>
                </div>
              )}
              {actionMessage && <p className="review-action-message" role="status">{actionMessage}</p>}
              <form className="review-form" onSubmit={saveMarks}>
                <div className="review-table-wrap">
                  <table className="review-criteria-table">
                    <thead>
                      <tr>
                        <th scope="col">Criterion</th>
                        <th scope="col">Maximum</th>
                        {isReadyReview && <th scope="col">AI suggestion</th>}
                        <th scope="col">Final mark</th>
                      </tr>
                    </thead>
                    <tbody>
                      {rubric.map((criterion) => {
                        const criterionId = String(criterion.id);
                        const suggestion = suggestionsById.get(criterionId);
                        const markError = getMarkError(
                          markInputs[criterionId] ?? '',
                          criterion.maxMark,
                        );
                        return (
                          <tr key={criterionId}>
                            <td>
                              <strong>{criterion.name}</strong>
                              {criterion.description && (
                                <span className="review-criterion-description">
                                  {criterion.description}
                                </span>
                              )}
                            </td>
                            <td>{String(criterion.maxMark)}</td>
                            {isReadyReview && (
                              <td>
                                {suggestion ? (
                                  <div className="review-suggestion">
                                    <strong>{String(suggestion.suggestedMark)}</strong>
                                    <p>{suggestion.explanation}</p>
                                    <button
                                      className="button button-secondary review-use-one"
                                      type="button"
                                      onClick={() => applySuggestion(
                                        criterionId,
                                        suggestion.suggestedMark,
                                      )}
                                    >
                                      Use AI suggestion
                                    </button>
                                  </div>
                                ) : <span className="muted">No suggestion</span>}
                              </td>
                            )}
                            <td>
                              <input
                                aria-label={`${criterion.name} final mark`}
                                type="text"
                                inputMode="decimal"
                                maxLength={9}
                                value={markInputs[criterionId] ?? ''}
                                onChange={(event) => updateMark(criterionId, event.target.value)}
                                aria-invalid={Boolean(markError)}
                                aria-describedby={markError
                                  ? `review-mark-error-${criterionId}`
                                  : undefined}
                                disabled={isSaving || isCompleting}
                              />
                              {markError && (
                                <span
                                  id={`review-mark-error-${criterionId}`}
                                  className="review-field-error"
                                  role="alert"
                                >
                                  {markError}
                                </span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
                {review.totalFinalMarks !== undefined && (
                  <p className="review-total">
                    Saved total from server: <strong>{String(review.totalFinalMarks)}</strong>
                  </p>
                )}
                {isDirty && (
                  <p className="review-unsaved-note">
                    {review.reviewed
                      ? 'These changes are not saved. Saving them will clear the Reviewed state; mark the review as reviewed again afterward.'
                      : 'You have unsaved final-mark changes. Save them before marking this review as reviewed.'}
                  </p>
                )}
                {reviewError && (
                  <p className="review-validation-error" role="alert">{reviewError}</p>
                )}
                <div className="review-buttons">
                  <button className="button" type="submit" disabled={!canSave || isSaving || isCompleting}>
                    {isSaving ? 'Saving...' : 'Save marks'}
                  </button>
                  <button
                    className="button button-secondary"
                    type="button"
                    disabled={!canComplete || isSaving || isCompleting}
                    onClick={completeReview}
                  >
                    {isCompleting
                      ? 'Completing...'
                      : review.reviewed
                        ? 'Already reviewed'
                        : 'Mark as reviewed'}
                  </button>
                </div>
              </form>
            </>
          ) : reviewError ? (
            <p className="form-error" role="alert"><strong>Error:</strong> {reviewError}</p>
          ) : null}
        </section>
      )}
    </section>
  );
}
