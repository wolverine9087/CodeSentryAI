-- Improved schema (PostgreSQL 13+)

CREATE EXTENSION IF NOT EXISTS citext;

-- Shared trigger: keep updated_at current
CREATE OR REPLACE FUNCTION set_updated_at() RETURNS trigger AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR(80) NOT NULL CHECK (char_length(btrim(name)) >= 2),
  email CITEXT NOT NULL UNIQUE,                 -- case-insensitive uniqueness
  password_hash TEXT NOT NULL,
  github_login TEXT,                            -- NULL = not connected
  -- Store ONLY ciphertext (encrypt in the app / KMS before insert).
  github_access_token_enc TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

DROP TRIGGER IF EXISTS users_set_updated_at ON users;
CREATE TRIGGER users_set_updated_at BEFORE UPDATE ON users
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE IF NOT EXISTS projects (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name VARCHAR(80) NOT NULL CHECK (char_length(btrim(name)) >= 2),
  description VARCHAR(300) NOT NULL DEFAULT '',
  review_count INTEGER NOT NULL DEFAULT 0 CHECK (review_count >= 0),
  issue_count INTEGER NOT NULL DEFAULT 0 CHECK (issue_count >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (id, owner_id)                         -- target for reviews' composite FK
);

CREATE INDEX IF NOT EXISTS projects_owner_updated_idx ON projects(owner_id, updated_at DESC);

DROP TRIGGER IF EXISTS projects_set_updated_at ON projects;
CREATE TRIGGER projects_set_updated_at BEFORE UPDATE ON projects
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE IF NOT EXISTS reviews (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID NOT NULL,
  owner_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  filename VARCHAR(240) NOT NULL DEFAULT 'snippet.js',
  source TEXT NOT NULL DEFAULT '',
  fixed_source TEXT NOT NULL DEFAULT '',
  summary TEXT NOT NULL DEFAULT '',
  score SMALLINT NOT NULL DEFAULT 100 CHECK (score BETWEEN 0 AND 100),
  issues JSONB NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(issues) = 'array'),
  duration_ms INTEGER NOT NULL DEFAULT 0 CHECK (duration_ms >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  -- Guarantees the review's owner is the project's owner
  FOREIGN KEY (project_id, owner_id) REFERENCES projects(id, owner_id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS reviews_owner_created_idx ON reviews(owner_id, created_at DESC);
CREATE INDEX IF NOT EXISTS reviews_project_created_idx ON reviews(project_id, created_at DESC);

-- Keep projects.review_count / issue_count in sync
CREATE OR REPLACE FUNCTION sync_project_counts() RETURNS trigger AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    UPDATE projects
       SET review_count = review_count + 1,
           issue_count  = issue_count + jsonb_array_length(NEW.issues)
     WHERE id = NEW.project_id;
  ELSIF TG_OP = 'DELETE' THEN
    UPDATE projects
       SET review_count = GREATEST(review_count - 1, 0),
           issue_count  = GREATEST(issue_count - jsonb_array_length(OLD.issues), 0)
     WHERE id = OLD.project_id;
  ELSIF TG_OP = 'UPDATE' THEN
    UPDATE projects
       SET issue_count = GREATEST(issue_count
             + jsonb_array_length(NEW.issues) - jsonb_array_length(OLD.issues), 0)
     WHERE id = NEW.project_id;
  END IF;
  RETURN NULL;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS reviews_sync_counts ON reviews;
CREATE TRIGGER reviews_sync_counts
  AFTER INSERT OR DELETE OR UPDATE OF issues ON reviews
  FOR EACH ROW EXECUTE FUNCTION sync_project_counts();