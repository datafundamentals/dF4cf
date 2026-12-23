-- One row per revision. Rows are added, never changed; the highest revision is current.
CREATE TABLE intent_revisions (
  id TEXT NOT NULL,
  revision INTEGER NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('active', 'waiting', 'retired')),
  type TEXT CHECK (type IN ('invariant', 'find-a-way-invariant', 'best-effort', 'threshold', 'preference', 'judgment')),
  statement TEXT NOT NULL,
  reason TEXT,
  related_to TEXT NOT NULL DEFAULT '[]',
  finding TEXT,
  author TEXT NOT NULL,
  date TEXT NOT NULL,
  PRIMARY KEY (id, revision),
  CHECK (status <> 'active' OR type IS NOT NULL)
);

-- The version rises with every change to the set of active intents, and never falls.
CREATE TABLE intent_collection (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  version INTEGER NOT NULL
);

INSERT INTO intent_collection (id, version) VALUES (1, 0);
