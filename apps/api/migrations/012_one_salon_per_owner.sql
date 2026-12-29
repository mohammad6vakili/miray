-- users.phone is already unique and normalized. Ownership is independent of
-- the editable contact phone, membership, suspension and subscription status.
-- Fail atomically on unresolved legacy owners instead of dropping tenant data.
ALTER TABLE salons ADD CONSTRAINT salons_one_per_owner UNIQUE (owner_id);
DROP INDEX salon_owner;
