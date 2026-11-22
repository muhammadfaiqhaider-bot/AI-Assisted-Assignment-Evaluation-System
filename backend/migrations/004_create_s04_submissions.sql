BEGIN;

CREATE TABLE IF NOT EXISTS submissions (
  id BIGSERIAL PRIMARY KEY,
  assignment_id BIGINT NOT NULL REFERENCES assignments(id) ON DELETE RESTRICT,
  student_id BIGINT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  original_filename VARCHAR(255) NOT NULL,
  mime_type VARCHAR(127) NOT NULL,
  file_size_bytes BIGINT NOT NULL,
  sha256 CHAR(64) NOT NULL,
  storage_key VARCHAR(255) NOT NULL,
  status TEXT NOT NULL DEFAULT 'accepted',
  submitted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT submissions_original_filename_check
    CHECK (
      LENGTH(BTRIM(original_filename)) BETWEEN 1 AND 255
      AND POSITION('/' IN original_filename) = 0
      AND POSITION(E'\\' IN original_filename) = 0
    ),
  CONSTRAINT submissions_mime_type_check
    CHECK (
      mime_type IN (
        'application/pdf',
        'application/msword',
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
      )
    ),
  CONSTRAINT submissions_file_size_check
    CHECK (file_size_bytes > 0 AND file_size_bytes <= 10485760),
  CONSTRAINT submissions_sha256_check
    CHECK (sha256 ~ '^[a-f0-9]{64}$'),
  CONSTRAINT submissions_storage_key_check
    CHECK (
      LENGTH(BTRIM(storage_key)) BETWEEN 1 AND 255
      AND POSITION('/' IN storage_key) = 0
      AND POSITION(E'\\' IN storage_key) = 0
      AND storage_key ~ '^[A-Za-z0-9][A-Za-z0-9_-]*\.(pdf|doc|docx)$'
    ),
  CONSTRAINT submissions_status_check
    CHECK (status IN ('accepted', 'superseded')),
  CONSTRAINT submissions_storage_key_unique UNIQUE (storage_key)
);

CREATE UNIQUE INDEX IF NOT EXISTS submissions_one_accepted_idx
  ON submissions (assignment_id, student_id)
  WHERE status = 'accepted';

CREATE INDEX IF NOT EXISTS submissions_assignment_submitted_idx
  ON submissions (assignment_id, submitted_at DESC);

CREATE INDEX IF NOT EXISTS submissions_student_assignment_idx
  ON submissions (student_id, assignment_id, submitted_at DESC);

CREATE INDEX IF NOT EXISTS submissions_assignment_status_idx
  ON submissions (assignment_id, status, submitted_at DESC);

CREATE INDEX IF NOT EXISTS submissions_student_status_idx
  ON submissions (student_id, status, submitted_at DESC);

COMMIT;
