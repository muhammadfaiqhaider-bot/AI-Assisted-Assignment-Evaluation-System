BEGIN;

CREATE TABLE IF NOT EXISTS evaluation_jobs (
  id BIGSERIAL PRIMARY KEY,
  submission_id BIGINT NOT NULL UNIQUE
    REFERENCES submissions(id) ON DELETE RESTRICT,
  assignment_id BIGINT NOT NULL REFERENCES assignments(id) ON DELETE RESTRICT,
  student_id BIGINT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  status TEXT NOT NULL DEFAULT 'queued',
  attempt_count INTEGER NOT NULL DEFAULT 0,
  available_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  locked_until TIMESTAMPTZ,
  lease_token UUID,
  last_error_code VARCHAR(64),
  last_error_message VARCHAR(500),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  completed_at TIMESTAMPTZ,
  CONSTRAINT evaluation_jobs_status_check
    CHECK (status IN ('queued', 'processing', 'ready_for_review', 'needs_attention', 'superseded')),
  CONSTRAINT evaluation_jobs_attempt_count_check
    CHECK (attempt_count BETWEEN 0 AND 3),
  CONSTRAINT evaluation_jobs_lease_check
    CHECK (
      (status = 'processing' AND locked_until IS NOT NULL AND lease_token IS NOT NULL)
      OR
      (status <> 'processing' AND locked_until IS NULL AND lease_token IS NULL)
    ),
  CONSTRAINT evaluation_jobs_error_check
    CHECK (
      (status = 'needs_attention' AND last_error_code IS NOT NULL AND last_error_message IS NOT NULL)
      OR
      (status <> 'needs_attention')
    )
);

CREATE INDEX IF NOT EXISTS evaluation_jobs_claim_idx
  ON evaluation_jobs (available_at, id)
  WHERE status IN ('queued', 'processing');

CREATE INDEX IF NOT EXISTS evaluation_jobs_assignment_status_idx
  ON evaluation_jobs (assignment_id, status, updated_at DESC);

CREATE TABLE IF NOT EXISTS evaluations (
  id BIGSERIAL PRIMARY KEY,
  job_id BIGINT NOT NULL UNIQUE REFERENCES evaluation_jobs(id) ON DELETE RESTRICT,
  submission_id BIGINT NOT NULL UNIQUE REFERENCES submissions(id) ON DELETE RESTRICT,
  assignment_id BIGINT NOT NULL REFERENCES assignments(id) ON DELETE RESTRICT,
  total_suggested_marks NUMERIC(10,2) NOT NULL,
  provider VARCHAR(32) NOT NULL,
  model VARCHAR(100) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT evaluations_total_non_negative
    CHECK (total_suggested_marks >= 0)
);

CREATE INDEX IF NOT EXISTS evaluations_assignment_idx
  ON evaluations (assignment_id, created_at DESC);

CREATE TABLE IF NOT EXISTS evaluation_criteria (
  id BIGSERIAL PRIMARY KEY,
  evaluation_id BIGINT NOT NULL
    REFERENCES evaluations(id) ON DELETE CASCADE,
  rubric_criterion_id BIGINT NOT NULL
    REFERENCES rubric_criteria(id) ON DELETE RESTRICT,
  criterion_name VARCHAR(100) NOT NULL,
  criterion_description VARCHAR(2000),
  max_mark NUMERIC(8,2) NOT NULL,
  suggested_mark NUMERIC(8,2) NOT NULL,
  explanation VARCHAR(4000) NOT NULL,
  position INTEGER NOT NULL,
  CONSTRAINT evaluation_criteria_max_mark_non_negative
    CHECK (max_mark >= 0),
  CONSTRAINT evaluation_criteria_suggested_mark_bounds
    CHECK (suggested_mark >= 0 AND suggested_mark <= max_mark),
  CONSTRAINT evaluation_criteria_explanation_not_blank
    CHECK (LENGTH(BTRIM(explanation)) > 0),
  CONSTRAINT evaluation_criteria_position_positive
    CHECK (position >= 1),
  CONSTRAINT evaluation_criteria_unique_rubric
    UNIQUE (evaluation_id, rubric_criterion_id),
  CONSTRAINT evaluation_criteria_unique_position
    UNIQUE (evaluation_id, position)
);

INSERT INTO evaluation_jobs (submission_id, assignment_id, student_id)
SELECT s.id, s.assignment_id, s.student_id
FROM submissions s
JOIN assignments a ON a.id = s.assignment_id
WHERE s.status = 'accepted'
  AND s.submitted_at <= a.deadline
  AND a.rubric_locked_at IS NOT NULL
ON CONFLICT (submission_id) DO NOTHING;

COMMIT;
