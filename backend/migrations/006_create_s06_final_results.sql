BEGIN;

CREATE TABLE IF NOT EXISTS final_results (
  submission_id BIGINT PRIMARY KEY
    REFERENCES submissions(id) ON DELETE RESTRICT,
  evaluation_id BIGINT UNIQUE
    REFERENCES evaluations(id) ON DELETE RESTRICT,
  assignment_id BIGINT NOT NULL
    REFERENCES assignments(id) ON DELETE RESTRICT,
  student_id BIGINT NOT NULL
    REFERENCES users(id) ON DELETE RESTRICT,
  total_final_marks NUMERIC(10,2) NOT NULL DEFAULT 0.00,
  reviewed BOOLEAN NOT NULL DEFAULT FALSE,
  reviewed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT final_results_total_non_negative
    CHECK (total_final_marks >= 0),
  CONSTRAINT final_results_review_timestamp_check
    CHECK (
      (reviewed = TRUE AND reviewed_at IS NOT NULL)
      OR (reviewed = FALSE AND reviewed_at IS NULL)
    )
);

CREATE INDEX IF NOT EXISTS final_results_assignment_idx
  ON final_results (assignment_id, student_id);

CREATE TABLE IF NOT EXISTS final_result_criteria (
  id BIGSERIAL PRIMARY KEY,
  submission_id BIGINT NOT NULL
    REFERENCES final_results(submission_id) ON DELETE CASCADE,
  rubric_criterion_id BIGINT NOT NULL
    REFERENCES rubric_criteria(id) ON DELETE RESTRICT,
  criterion_name VARCHAR(100) NOT NULL,
  criterion_description VARCHAR(2000),
  max_mark NUMERIC(8,2) NOT NULL,
  final_mark NUMERIC(8,2) NOT NULL,
  position INTEGER NOT NULL,
  CONSTRAINT final_result_criteria_mark_bounds
    CHECK (final_mark >= 0 AND final_mark <= max_mark),
  CONSTRAINT final_result_criteria_unique_rubric
    UNIQUE (submission_id, rubric_criterion_id),
  CONSTRAINT final_result_criteria_unique_position
    UNIQUE (submission_id, position)
);

CREATE INDEX IF NOT EXISTS final_result_criteria_submission_position_idx
  ON final_result_criteria (submission_id, position);

COMMIT;
