PRAGMA foreign_keys = ON;
PRAGMA journal_mode = WAL;

CREATE TABLE statuses (
  id         TEXT PRIMARY KEY,
  label      TEXT NOT NULL,
  color      TEXT NOT NULL,
  is_default INTEGER NOT NULL DEFAULT 0,
  position   INTEGER NOT NULL
);

CREATE TABLE columns (
  id        TEXT PRIMARY KEY,
  title     TEXT NOT NULL,
  status_id TEXT NOT NULL REFERENCES statuses(id),
  position  INTEGER NOT NULL
);

CREATE TABLE tasks (
  id          TEXT PRIMARY KEY,
  title       TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  status_id   TEXT NOT NULL REFERENCES statuses(id),
  priority    INTEGER NOT NULL DEFAULT 0,
  due_date    TEXT,
  start_date  TEXT,
  sort_order  INTEGER NOT NULL DEFAULT 0,
  created_at  TEXT NOT NULL,
  updated_at  TEXT NOT NULL
);

CREATE TABLE task_dependencies (
  task_id       TEXT NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
  depends_on_id TEXT NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
  PRIMARY KEY (task_id, depends_on_id)
);

CREATE TABLE column_tasks (
  column_id TEXT NOT NULL REFERENCES columns(id) ON DELETE CASCADE,
  task_id   TEXT NOT NULL REFERENCES tasks(id)   ON DELETE CASCADE,
  position  INTEGER NOT NULL,
  PRIMARY KEY (column_id, task_id)
);

CREATE TABLE settings (
  key   TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

-- Seed defaults (matches DEFAULT_STATUSES in statusSlice.ts)
INSERT INTO statuses (id, label, color, is_default, position) VALUES
  ('todo',        'To Do',       '#94a3b8', 1, 0),
  ('in-progress', 'In Progress', '#fbbf24', 1, 1),
  ('done',        'Done',        '#4ade80', 1, 2),
  ('archived',    'Archived',    '#d1d5db', 1, 3);

INSERT INTO columns (id, title, status_id, position) VALUES
  ('col-todo',        'To Do',       'todo',        0),
  ('col-in-progress', 'In Progress', 'in-progress', 1),
  ('col-done',        'Done',        'done',        2);

INSERT INTO settings (key, value) VALUES
  ('viewMode', 'list'),
  ('theme',    'light');
