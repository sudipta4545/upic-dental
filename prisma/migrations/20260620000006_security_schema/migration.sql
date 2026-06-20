CREATE TABLE IF NOT EXISTS user_sessions (
  id           UUID        NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id      UUID        NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  session_id   TEXT        NOT NULL UNIQUE,
  user_agent   TEXT,
  ip_address   TEXT,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  revoked_at   TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS user_sessions_user_id_idx   ON user_sessions(user_id);
CREATE INDEX IF NOT EXISTS user_sessions_session_id_idx ON user_sessions(session_id);

CREATE TABLE IF NOT EXISTS consent_records (
  id              UUID        NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id         UUID        NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  terms_version   TEXT        NOT NULL,
  privacy_version TEXT        NOT NULL,
  consent_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  ip_address      TEXT,
  user_agent      TEXT
);
CREATE INDEX IF NOT EXISTS consent_records_user_id_idx ON consent_records(user_id);
