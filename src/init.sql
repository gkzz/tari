CREATE TABLE IF NOT EXISTS pantry (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  revision INTEGER NOT NULL,
  data TEXT NOT NULL CHECK (json_valid(data))
);
INSERT OR IGNORE INTO pantry (id, revision, data) VALUES (1, 0, '{}');
