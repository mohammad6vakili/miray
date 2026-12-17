ALTER TABLE salons
  ADD COLUMN description text NOT NULL DEFAULT '' CHECK (length(description) <= 600),
  ADD COLUMN instagram text NOT NULL DEFAULT '' CHECK (length(instagram) <= 30),
  ADD COLUMN logo text CHECK (octet_length(logo) <= 32768);

CREATE TABLE branches (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  salon_id uuid NOT NULL REFERENCES salons(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (length(trim(name)) BETWEEN 2 AND 100),
  phone text NOT NULL DEFAULT '',
  city text NOT NULL DEFAULT '',
  address text NOT NULL DEFAULT '',
  hours jsonb CHECK (jsonb_typeof(hours) = 'array' AND jsonb_array_length(hours) = 7),
  is_primary boolean NOT NULL DEFAULT false,
  enabled boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT statement_timestamp(),
  CHECK (NOT is_primary OR enabled)
);
CREATE UNIQUE INDEX primary_branch ON branches(salon_id) WHERE is_primary;
CREATE UNIQUE INDEX branch_name ON branches(
  salon_id, lower(translate(regexp_replace(trim(name), '\s+', ' ', 'g'),
    'كي۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩', 'کی01234567890123456789'))
);
CREATE INDEX salon_branches ON branches(salon_id, is_primary DESC, created_at, id);

-- Migrations run as a non-bypass role in production. Read existing salons under
-- the platform scope only during this backfill, before enabling branch RLS.
SELECT set_config('miray.scope', '{"admin":true}', true);
INSERT INTO branches(salon_id, name, phone, city, address, is_primary)
  SELECT id, 'شعبه اول', phone, city, address, true FROM salons;
SELECT set_config('miray.scope', '', true);

ALTER TABLE branches ENABLE ROW LEVEL SECURITY;
ALTER TABLE branches FORCE ROW LEVEL SECURITY;
CREATE POLICY own_branches ON branches USING (
  salon_id = miray_scope('salonId')::uuid
  AND salon_id IN (SELECT id FROM salons WHERE owner_id = miray_scope('ownerId')::uuid)
);
CREATE POLICY keep_primary ON branches AS RESTRICTIVE FOR DELETE USING (NOT is_primary);
