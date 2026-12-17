ALTER TABLE users ADD COLUMN avatar text CHECK (octet_length(avatar) <= 32768);
