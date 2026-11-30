-- Subscribers and their personal stats.
CREATE TABLE IF NOT EXISTS users (
  chat_id      INTEGER PRIMARY KEY,
  first_name   TEXT,
  username     TEXT,
  tz           TEXT    NOT NULL DEFAULT 'Asia/Kolkata',
  active       INTEGER NOT NULL DEFAULT 1,   -- receives scheduled updates
  blocked      INTEGER NOT NULL DEFAULT 0,   -- blocked by an admin
  last_msg_id  INTEGER,                      -- last scheduled update (deleted before the next one)
  last_slot    TEXT,                         -- e.g. '2026-11-30:evening'
  streak       INTEGER NOT NULL DEFAULT 0,
  best_streak  INTEGER NOT NULL DEFAULT 0,
  last_done    TEXT,                         -- local date of last "done"
  sprints      INTEGER NOT NULL DEFAULT 0,
  focus_min    INTEGER NOT NULL DEFAULT 0,
  focus_today  INTEGER NOT NULL DEFAULT 0,
  focus_day    TEXT,
  created_at   INTEGER NOT NULL,
  seen_at      INTEGER
);
CREATE INDEX IF NOT EXISTS idx_users_active ON users (active, blocked);

-- One running focus/break sprint per chat.
CREATE TABLE IF NOT EXISTS sprints (
  chat_id  INTEGER PRIMARY KEY,
  msg_id   INTEGER NOT NULL,
  kind     TEXT    NOT NULL DEFAULT 'focus', -- focus | break
  started  INTEGER NOT NULL,
  ends     INTEGER NOT NULL,
  minutes  INTEGER NOT NULL
);

-- Admin broadcasts are queued here and drained by the cron, a batch per minute.
CREATE TABLE IF NOT EXISTS jobs (
  id         TEXT PRIMARY KEY,
  kind       TEXT    NOT NULL,               -- custom | progress
  text       TEXT,
  admin_id   INTEGER,
  total      INTEGER NOT NULL DEFAULT 0,
  sent       INTEGER NOT NULL DEFAULT 0,
  failed     INTEGER NOT NULL DEFAULT 0,
  status     TEXT    NOT NULL DEFAULT 'draft', -- draft | running | done | cancelled
  created_at INTEGER NOT NULL,
  done_at    INTEGER
);
CREATE TABLE IF NOT EXISTS outbox (
  id      INTEGER PRIMARY KEY AUTOINCREMENT,
  job_id  TEXT    NOT NULL,
  chat_id INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_outbox_job ON outbox (job_id);

-- Runtime settings (admin-editable) and small caches.
CREATE TABLE IF NOT EXISTS meta (
  key     TEXT PRIMARY KEY,
  value   TEXT NOT NULL,
  updated INTEGER
);
