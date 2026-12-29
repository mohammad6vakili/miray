ALTER TABLE users ADD COLUMN password_hash text;
ALTER TABLE staff ADD COLUMN initial_password_hash text;
ALTER TABLE otp_requests ADD COLUMN purpose text NOT NULL DEFAULT 'signup'
  CHECK (purpose IN ('signup','reset'));

UPDATE sessions
SET expires_at=least(expires_at,now()+interval '24 hours')
WHERE user_id IS NOT NULL AND expires_at>now()+interval '24 hours';
