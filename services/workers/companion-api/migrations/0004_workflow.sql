-- Every saved workflow is kept, so that a run can name the version it used.
CREATE TABLE workflow_versions (
  version INTEGER PRIMARY KEY,
  saved_at TEXT NOT NULL,
  saved_by TEXT NOT NULL,
  record TEXT NOT NULL
);
