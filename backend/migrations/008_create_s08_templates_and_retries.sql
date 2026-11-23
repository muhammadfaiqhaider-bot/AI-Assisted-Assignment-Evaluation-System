BEGIN;

ALTER TABLE evaluation_jobs
  ADD COLUMN IF NOT EXISTS retry_count INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS last_retried_at TIMESTAMPTZ;

CREATE TABLE IF NOT EXISTS rubric_templates (
  id BIGSERIAL PRIMARY KEY,
  teacher_id BIGINT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  name VARCHAR(100) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT rubric_templates_name_not_blank CHECK (LENGTH(BTRIM(name)) > 0)
);

CREATE INDEX IF NOT EXISTS rubric_templates_teacher_idx
  ON rubric_templates (teacher_id, name, id);

CREATE TABLE IF NOT EXISTS rubric_template_criteria (
  id BIGSERIAL PRIMARY KEY,
  template_id BIGINT NOT NULL REFERENCES rubric_templates(id) ON DELETE CASCADE,
  name VARCHAR(100) NOT NULL,
  description VARCHAR(2000),
  max_mark NUMERIC(8,2) NOT NULL,
  position INTEGER NOT NULL,
  CONSTRAINT rubric_template_criteria_name_not_blank CHECK (LENGTH(BTRIM(name)) > 0),
  CONSTRAINT rubric_template_criteria_max_mark_not_negative CHECK (max_mark >= 0),
  CONSTRAINT rubric_template_criteria_position_positive CHECK (position >= 1),
  CONSTRAINT rubric_template_criteria_position_unique UNIQUE (template_id, position)
);

COMMIT;
