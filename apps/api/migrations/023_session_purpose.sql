ALTER TABLE sessions ADD COLUMN purpose text NOT NULL DEFAULT 'login'
  CHECK (purpose IN ('login', 'setup', 'launch'));
