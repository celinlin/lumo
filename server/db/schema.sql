-- Lumo — SQLite schema (dev / demo / single-node).
-- The production Postgres + RLS equivalent lives in supabase/migrations/0001_init.sql.
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE COLLATE NOCASE,
  password_hash TEXT,
  name TEXT NOT NULL DEFAULT '',
  locale TEXT NOT NULL DEFAULT 'fr',
  theme TEXT NOT NULL DEFAULT 'system',
  is_demo INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Sign-in through an identity provider (LinkedIn OpenID Connect): the provider's stable subject → one account.
CREATE TABLE IF NOT EXISTS user_identities (
  provider TEXT NOT NULL,
  subject TEXT NOT NULL,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  email TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (provider, subject)
);
CREATE INDEX IF NOT EXISTS idx_user_identities_user ON user_identities(user_id);

CREATE TABLE IF NOT EXISTS sessions (
  id TEXT PRIMARY KEY,               -- sha256 of the cookie token
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS candidate_profiles (
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  first_name TEXT DEFAULT '', last_name TEXT DEFAULT '', email TEXT DEFAULT '', phone TEXT DEFAULT '',
  headline TEXT DEFAULT '', summary TEXT DEFAULT '', city TEXT DEFAULT '', country TEXT DEFAULT 'France',
  links TEXT NOT NULL DEFAULT '[]', mobility TEXT DEFAULT '', availability TEXT DEFAULT '', work_authorization TEXT DEFAULT '',
  goal TEXT, onboarding_step INTEGER NOT NULL DEFAULT 0, onboarding_done INTEGER NOT NULL DEFAULT 0,
  agent_paused INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS experiences (
  id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title TEXT NOT NULL, company TEXT NOT NULL, location TEXT, start TEXT, "end" TEXT, current INTEGER DEFAULT 0,
  description TEXT, achievements TEXT NOT NULL DEFAULT '[]', skills TEXT NOT NULL DEFAULT '[]', sort INTEGER DEFAULT 0
);
CREATE TABLE IF NOT EXISTS education (
  id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  school TEXT NOT NULL, degree TEXT, field TEXT, start TEXT, "end" TEXT, description TEXT
);
CREATE TABLE IF NOT EXISTS skills (
  id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL, category TEXT NOT NULL DEFAULT 'hard', level INTEGER,
  UNIQUE(user_id, name)
);
CREATE TABLE IF NOT EXISTS languages (
  id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL, level TEXT NOT NULL DEFAULT '', UNIQUE(user_id, name)
);
CREATE TABLE IF NOT EXISTS profile_items (
  id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind TEXT NOT NULL, title TEXT NOT NULL, org TEXT, date TEXT, url TEXT, description TEXT
);

CREATE TABLE IF NOT EXISTS preferences (
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  data TEXT NOT NULL DEFAULT '{}',
  learned TEXT NOT NULL DEFAULT '{}',          -- learned weights from swipes (resettable)
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS writing_preferences (
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  data TEXT NOT NULL DEFAULT '{}',
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS ats_answers (
  id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  question_key TEXT NOT NULL, question TEXT NOT NULL, answer TEXT NOT NULL, validated INTEGER NOT NULL DEFAULT 1,
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(user_id, question_key)
);

CREATE TABLE IF NOT EXISTS documents (
  id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind TEXT NOT NULL,                -- cv_master | cv_tailored | cover_letter | diploma | certification | portfolio | other
  title TEXT NOT NULL, application_id TEXT, current_version_id TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS document_versions (
  id TEXT PRIMARY KEY, document_id TEXT NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
  version INTEGER NOT NULL, content TEXT,           -- JSON (structured CV / letter) for generated docs
  file_path TEXT, mime TEXT, size INTEGER, sha256 TEXT NOT NULL,
  source TEXT NOT NULL DEFAULT 'user',             -- import | ai | user | local-engine
  note TEXT, created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(document_id, version)
);

CREATE TABLE IF NOT EXISTS companies (
  id TEXT PRIMARY KEY, name TEXT NOT NULL, normalized TEXT NOT NULL UNIQUE,
  domain TEXT, logo_url TEXT, description TEXT, size TEXT, sector TEXT,
  research TEXT, research_at TEXT
);
CREATE TABLE IF NOT EXISTS jobs (
  id TEXT PRIMARY KEY, fingerprint TEXT NOT NULL UNIQUE, company_id TEXT NOT NULL REFERENCES companies(id),
  title TEXT NOT NULL, location TEXT NOT NULL DEFAULT '', country TEXT, contract TEXT, remote TEXT,
  salary_min REAL, salary_max REAL, salary_currency TEXT, salary_text TEXT,
  description TEXT NOT NULL DEFAULT '', skills TEXT NOT NULL DEFAULT '[]',
  published_at TEXT, last_checked_at TEXT NOT NULL DEFAULT (datetime('now')), status TEXT NOT NULL DEFAULT 'active',
  apply_url TEXT NOT NULL, ats_type TEXT NOT NULL DEFAULT 'unknown', ats_ref TEXT NOT NULL DEFAULT '{}',
  is_demo INTEGER NOT NULL DEFAULT 0, owner_user_id TEXT,  -- owner set when imported privately by URL/text
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS jobs_company ON jobs(company_id);
CREATE TABLE IF NOT EXISTS job_sources (
  id TEXT PRIMARY KEY, job_id TEXT NOT NULL REFERENCES jobs(id) ON DELETE CASCADE,
  source TEXT NOT NULL, external_id TEXT NOT NULL, url TEXT NOT NULL, fetched_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(source, external_id)
);
CREATE TABLE IF NOT EXISTS job_interactions (
  id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  job_id TEXT NOT NULL REFERENCES jobs(id) ON DELETE CASCADE,
  action TEXT NOT NULL,              -- pass | like | save | view | undo
  reason TEXT, created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS ji_user ON job_interactions(user_id, job_id);
CREATE TABLE IF NOT EXISTS match_results (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, job_id TEXT NOT NULL REFERENCES jobs(id) ON DELETE CASCADE,
  score INTEGER NOT NULL, data TEXT NOT NULL, computed_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (user_id, job_id)
);

CREATE TABLE IF NOT EXISTS applications (
  id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  job_id TEXT NOT NULL REFERENCES jobs(id),
  status TEXT NOT NULL DEFAULT 'preparing',
  cv_doc_id TEXT, letter_doc_id TEXT,
  changes TEXT NOT NULL DEFAULT '[]', quality TEXT, missing TEXT NOT NULL DEFAULT '[]', research TEXT,
  channel TEXT NOT NULL DEFAULT 'assisted',
  snoozed_until TEXT, submitted_at TEXT, confirmation TEXT, next_step TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')), updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(user_id, job_id)                          -- one application per job per user: hard duplicate guard
);
CREATE TABLE IF NOT EXISTS application_answers (
  id TEXT PRIMARY KEY, application_id TEXT NOT NULL REFERENCES applications(id) ON DELETE CASCADE,
  field_key TEXT NOT NULL, question TEXT NOT NULL, answer TEXT, source TEXT NOT NULL DEFAULT 'validated',
  required INTEGER NOT NULL DEFAULT 0, UNIQUE(application_id, field_key)
);
CREATE TABLE IF NOT EXISTS application_authorizations (
  id TEXT PRIMARY KEY, application_id TEXT NOT NULL REFERENCES applications(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  dossier_hash TEXT NOT NULL, manifest TEXT NOT NULL,   -- exact list of what will be sent
  authorized_at TEXT NOT NULL DEFAULT (datetime('now')), revoked_at TEXT, consumed_at TEXT, user_agent TEXT
);
CREATE TABLE IF NOT EXISTS application_events (
  id TEXT PRIMARY KEY, application_id TEXT NOT NULL REFERENCES applications(id) ON DELETE CASCADE,
  from_status TEXT, to_status TEXT, actor TEXT NOT NULL, message TEXT NOT NULL, data TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
-- Submission ledger: exactly one successful submission per application (duplicate prevention).
CREATE TABLE IF NOT EXISTS submissions (
  id TEXT PRIMARY KEY, application_id TEXT NOT NULL UNIQUE REFERENCES applications(id) ON DELETE CASCADE,
  authorization_id TEXT NOT NULL REFERENCES application_authorizations(id),
  connector TEXT NOT NULL, destination TEXT NOT NULL, payload_manifest TEXT NOT NULL,
  proof TEXT, created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS agent_tasks (
  id TEXT PRIMARY KEY, user_id TEXT REFERENCES users(id) ON DELETE CASCADE,
  type TEXT NOT NULL, payload TEXT NOT NULL DEFAULT '{}',
  status TEXT NOT NULL DEFAULT 'queued',     -- queued | running | done | failed | blocked | cancelled
  attempts INTEGER NOT NULL DEFAULT 0, max_attempts INTEGER NOT NULL DEFAULT 3,
  run_after TEXT NOT NULL DEFAULT (datetime('now')), locked_at TEXT, last_error TEXT, result TEXT,
  idempotency_key TEXT UNIQUE,
  created_at TEXT NOT NULL DEFAULT (datetime('now')), updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS tasks_pick ON agent_tasks(status, run_after);

CREATE TABLE IF NOT EXISTS activity (
  id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind TEXT NOT NULL, title TEXT NOT NULL, detail TEXT, state TEXT NOT NULL DEFAULT 'done', link TEXT, data TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS activity_user ON activity(user_id, created_at);

CREATE TABLE IF NOT EXISTS email_connections (
  id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  provider TEXT NOT NULL, status TEXT NOT NULL, scopes TEXT, created_at TEXT NOT NULL DEFAULT (datetime('now')), revoked_at TEXT
);
CREATE TABLE IF NOT EXISTS emails (
  id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  sender TEXT, subject TEXT, body TEXT NOT NULL, received_at TEXT NOT NULL DEFAULT (datetime('now')),
  classification TEXT, summary TEXT, application_id TEXT REFERENCES applications(id) ON DELETE SET NULL,
  extracted TEXT, suggested_reply TEXT, handled INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS interviews (
  id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  application_id TEXT NOT NULL REFERENCES applications(id) ON DELETE CASCADE,
  scheduled_at TEXT, kind TEXT, location TEXT, notes TEXT, prep TEXT, practice TEXT NOT NULL DEFAULT '[]',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS notifications (
  id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind TEXT NOT NULL, title TEXT NOT NULL, body TEXT, link TEXT, read_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS badges (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, badge TEXT NOT NULL,
  earned_at TEXT NOT NULL DEFAULT (datetime('now')), PRIMARY KEY (user_id, badge)
);
CREATE TABLE IF NOT EXISTS scout_boards (
  id TEXT PRIMARY KEY, user_id TEXT REFERENCES users(id) ON DELETE CASCADE,  -- NULL = platform-wide
  ats TEXT NOT NULL, token TEXT NOT NULL, company_name TEXT NOT NULL, enabled INTEGER NOT NULL DEFAULT 1,
  last_run_at TEXT, last_result TEXT, UNIQUE(ats, token, user_id)
);
CREATE TABLE IF NOT EXISTS audit_logs (
  id TEXT PRIMARY KEY, user_id TEXT, action TEXT NOT NULL, target TEXT, data TEXT, ip TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- ───────── Collection engine (additive) ─────────
-- Lifecycle of each offer as seen by the collectors: created / updated / expired / reopened / merged.
CREATE TABLE IF NOT EXISTS job_events (
  id TEXT PRIMARY KEY, job_id TEXT NOT NULL REFERENCES jobs(id) ON DELETE CASCADE,
  board_id TEXT, kind TEXT NOT NULL, detail TEXT, created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS job_events_time ON job_events(created_at);
CREATE INDEX IF NOT EXISTS job_events_board ON job_events(board_id, created_at);
-- One row per collector run (per board or per search source).
CREATE TABLE IF NOT EXISTS source_runs (
  id TEXT PRIMARY KEY, board_id TEXT, connector TEXT NOT NULL, trigger TEXT NOT NULL DEFAULT 'schedule',
  started_at TEXT NOT NULL DEFAULT (datetime('now')), finished_at TEXT, duration_ms INTEGER,
  fetched INTEGER DEFAULT 0, created INTEGER DEFAULT 0, updated INTEGER DEFAULT 0, expired INTEGER DEFAULT 0, merged INTEGER DEFAULT 0,
  ok INTEGER, error TEXT
);
CREATE INDEX IF NOT EXISTS source_runs_time ON source_runs(started_at);
-- Employer-issued API keys for official application APIs (Greenhouse Job Board API, Lever Postings API). Encrypted at rest.
CREATE TABLE IF NOT EXISTS board_credentials (
  board_id TEXT PRIMARY KEY REFERENCES scout_boards(id) ON DELETE CASCADE,
  kind TEXT NOT NULL, secret_enc TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- ───────── Collection v2 · watchlist · Daily Drop (additive) ─────────
CREATE INDEX IF NOT EXISTS job_sources_job ON job_sources(job_id);
CREATE INDEX IF NOT EXISTS source_runs_conn ON source_runs(connector, started_at);
-- A user watches a company / careers site. The board itself lives in scout_boards (shared platform catalog).
CREATE TABLE IF NOT EXISTS watchlist (
  id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  board_id TEXT NOT NULL REFERENCES scout_boards(id) ON DELETE CASCADE,
  input_url TEXT NOT NULL, label TEXT, created_board INTEGER NOT NULL DEFAULT 0,
  notified_count INTEGER NOT NULL DEFAULT 0, last_notified_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(user_id, board_id)
);
CREATE INDEX IF NOT EXISTS watchlist_board ON watchlist(board_id);
-- Today's curated selection per user: built once per (user, local day), then stable.
CREATE TABLE IF NOT EXISTS daily_drops (
  id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  day TEXT NOT NULL, size INTEGER NOT NULL, semantic TEXT NOT NULL DEFAULT 'local',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(user_id, day)
);
CREATE TABLE IF NOT EXISTS daily_drop_items (
  drop_id TEXT NOT NULL REFERENCES daily_drops(id) ON DELETE CASCADE,
  job_id TEXT NOT NULL REFERENCES jobs(id) ON DELETE CASCADE,
  position INTEGER NOT NULL, tier TEXT NOT NULL, exploration INTEGER NOT NULL DEFAULT 0,
  rank REAL NOT NULL DEFAULT 0, fit TEXT NOT NULL DEFAULT '{}',          -- frozen tier + reasons at build time
  decision TEXT, decided_at TEXT, interaction_id TEXT,                  -- like | pass | save (NULL = not decided yet)
  PRIMARY KEY (drop_id, job_id)
);

-- ───────── Audience (first-party, cookieless) ─────────
-- One row per page view or visitor-funnel step. Deliberately anonymous: no IP, no user id, no identifier of any kind,
-- only the day, the path (no query string), the referring site's host and a coarse device class. Kept 13 months.
CREATE TABLE IF NOT EXISTS audience_events (
  id INTEGER PRIMARY KEY,
  day TEXT NOT NULL,                 -- YYYY-MM-DD, Paris time
  kind TEXT NOT NULL,                -- view | step
  name TEXT NOT NULL,                -- path for a view, step name for a step
  referrer TEXT,                     -- host of the referring site (views that open the site only)
  device TEXT,                       -- mobile | tablet | desktop
  entry INTEGER NOT NULL DEFAULT 0   -- 1 = first page of a visit (a page load), 0 = navigation inside the app
);
CREATE INDEX IF NOT EXISTS audience_day ON audience_events(day);
CREATE INDEX IF NOT EXISTS audience_kind ON audience_events(kind, name, day);
