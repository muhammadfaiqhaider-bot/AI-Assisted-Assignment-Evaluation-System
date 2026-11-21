BEGIN;

CREATE TABLE IF NOT EXISTS assignments (
  id BIGSERIAL PRIMARY KEY,
  classroom_id BIGINT NOT NULL REFERENCES classrooms(id) ON DELETE RESTRICT,
  title VARCHAR(200) NOT NULL,
  description VARCHAR(5000),
  deadline TIMESTAMPTZ NOT NULL,
  rubric_locked_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT assignments_title_not_blank CHECK (LENGTH(BTRIM(title)) > 0)
);

CREATE TABLE IF NOT EXISTS rubric_criteria (
  id BIGSERIAL PRIMARY KEY,
  assignment_id BIGINT NOT NULL REFERENCES assignments(id) ON DELETE CASCADE,
  name VARCHAR(100) NOT NULL,
  description VARCHAR(2000),
  max_mark NUMERIC(8,2) NOT NULL,
  position INTEGER NOT NULL,
  CONSTRAINT rubric_criteria_name_not_blank CHECK (LENGTH(BTRIM(name)) > 0),
  CONSTRAINT rubric_criteria_max_mark_not_negative CHECK (max_mark >= 0),
  CONSTRAINT rubric_criteria_position_positive CHECK (position >= 1),
  CONSTRAINT rubric_criteria_position_unique UNIQUE (assignment_id, position)
);

CREATE INDEX IF NOT EXISTS assignments_classroom_deadline_idx
  ON assignments (classroom_id, deadline, created_at DESC);

CREATE INDEX IF NOT EXISTS rubric_criteria_assignment_position_idx
  ON rubric_criteria (assignment_id, position);

COMMIT;
