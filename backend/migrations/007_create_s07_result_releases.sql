BEGIN;

CREATE TABLE IF NOT EXISTS assignment_result_releases (
  assignment_id BIGINT PRIMARY KEY
    REFERENCES assignments(id) ON DELETE CASCADE,
  released_by BIGINT NOT NULL
    REFERENCES users(id) ON DELETE RESTRICT,
  released_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

COMMIT;
