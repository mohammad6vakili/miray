-- A verified phone can start salon setup without creating a nameless user.
-- All existing account authorization joins sessions.user_id to users.id.
ALTER TABLE sessions
  ALTER COLUMN user_id DROP NOT NULL,
  ADD COLUMN pending_phone text CHECK (pending_phone ~ '^09[0-9]{9}$'),
  ADD CONSTRAINT session_identity CHECK ((user_id IS NULL) <> (pending_phone IS NULL));
