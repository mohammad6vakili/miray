-- A phone challenge is not an account. Never invent a name for an existing
-- user. Resolve any legacy unnamed rows before applying this migration.
ALTER TABLE users
  ALTER COLUMN name DROP DEFAULT,
  ADD CONSTRAINT users_full_name CHECK (
    char_length(name) BETWEEN 3 AND 100
    AND name !~ '[0-9۰-۹٠-٩]'
    AND translate(name, U&'\200C\200D.''’‐‑-', '') ~ '^[^[:space:][:punct:]]+( [^[:space:][:punct:]]+)+$'
  );
