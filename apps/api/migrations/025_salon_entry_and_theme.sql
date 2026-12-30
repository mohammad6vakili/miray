ALTER TABLE users ADD COLUMN theme text NOT NULL DEFAULT 'light' CHECK (theme IN ('light', 'dark'));

ALTER TABLE sessions DROP CONSTRAINT sessions_purpose_check;
ALTER TABLE sessions ADD CONSTRAINT sessions_purpose_check CHECK (purpose IN ('login', 'setup', 'launch', 'role'));
ALTER TABLE sessions ADD COLUMN provider_mode boolean NOT NULL DEFAULT false;
ALTER TABLE sessions ADD CONSTRAINT provider_login_scope
  CHECK (NOT provider_mode OR (purpose = 'login' AND NOT customer AND tenant_id IS NOT NULL));

ALTER TABLE otp_requests ADD COLUMN tenant_id uuid REFERENCES salons(id) ON DELETE CASCADE;
DELETE FROM otp_requests WHERE purpose = 'customer';
