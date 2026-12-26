CREATE TABLE users (id INTEGER PRIMARY KEY, login TEXT NOT NULL, name TEXT, avatar TEXT);

CREATE TABLE connections (
  user_id INTEGER NOT NULL, platform TEXT NOT NULL, mcp_url TEXT NOT NULL,
  token TEXT NOT NULL, last2 TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'ok',
  PRIMARY KEY (user_id, platform)
);

CREATE TABLE tasks (
  id TEXT PRIMARY KEY, user_id INTEGER NOT NULL,
  name TEXT NOT NULL, what TEXT NOT NULL, code TEXT NOT NULL, machine TEXT NOT NULL,
  sent_by TEXT NOT NULL, platform TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('queued','running','done','failed','stopped')),
  provider_ref TEXT, stop_requested INTEGER NOT NULL DEFAULT 0, next_check_at INTEGER NOT NULL DEFAULT 0,
  sent_at INTEGER NOT NULL, started_at INTEGER, ended_at INTEGER,
  result_line TEXT NOT NULL DEFAULT '', figures TEXT NOT NULL DEFAULT '[]', error TEXT NOT NULL DEFAULT '',
  log TEXT NOT NULL DEFAULT '', read_at INTEGER, cleared_at INTEGER
);
CREATE INDEX tasks_user ON tasks (user_id, ended_at, sent_at);
CREATE INDEX tasks_due ON tasks (status, next_check_at);

-- Only ever added to.
CREATE TABLE events (id INTEGER PRIMARY KEY, task_id TEXT NOT NULL, type TEXT NOT NULL, at INTEGER NOT NULL, detail TEXT NOT NULL DEFAULT '');
CREATE INDEX events_task ON events (task_id, id);

CREATE TABLE files (task_id TEXT NOT NULL, name TEXT NOT NULL, bytes INTEGER, PRIMARY KEY (task_id, name));

CREATE TABLE mcp_clients (user_id INTEGER NOT NULL, name TEXT NOT NULL, last_used_at INTEGER NOT NULL, PRIMARY KEY (user_id, name));
