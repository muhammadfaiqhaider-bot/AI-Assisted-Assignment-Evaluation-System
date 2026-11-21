BEGIN;

CREATE TABLE IF NOT EXISTS classrooms (
  id BIGSERIAL PRIMARY KEY,
  teacher_id BIGINT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  name VARCHAR(100) NOT NULL,
  join_code VARCHAR(10) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT classrooms_name_not_blank CHECK (LENGTH(BTRIM(name)) > 0),
  CONSTRAINT classrooms_join_code_format CHECK (join_code ~ '^[A-HJ-NP-Z2-9]{10}$'),
  CONSTRAINT classrooms_join_code_key UNIQUE (join_code)
);

CREATE TABLE IF NOT EXISTS classroom_memberships (
  classroom_id BIGINT NOT NULL REFERENCES classrooms(id) ON DELETE CASCADE,
  student_id BIGINT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  joined_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT classroom_memberships_pkey PRIMARY KEY (classroom_id, student_id)
);

CREATE INDEX IF NOT EXISTS classroom_memberships_student_idx
  ON classroom_memberships (student_id, joined_at DESC);

COMMIT;
