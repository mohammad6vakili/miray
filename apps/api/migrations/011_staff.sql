-- Keep a salon's staff profile separate from the user's account. A mobile number
-- alone never grants access; only an explicit invitation links a user.
ALTER TABLE users ADD UNIQUE (id, phone);
ALTER TABLE salons ADD UNIQUE (id, owner_id);
ALTER TABLE branches ADD UNIQUE (salon_id, id);
ALTER TABLE sessions ADD COLUMN signed_in_at timestamptz NOT NULL DEFAULT statement_timestamp();

CREATE TABLE staff (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  salon_id uuid NOT NULL,
  owner_id uuid NOT NULL,
  name text NOT NULL CHECK (length(trim(name)) BETWEEN 2 AND 100),
  phone text NOT NULL CHECK (phone ~ '^09[0-9]{9}$'),
  kind text NOT NULL CHECK (kind IN ('provider','employee')),
  role text NOT NULL CHECK (role IN ('member','reception','manager')),
  specialty text NOT NULL DEFAULT '' CHECK (length(specialty) <= 100),
  avatar text CHECK (octet_length(avatar) <= 32768),
  hours jsonb CHECK (jsonb_typeof(hours) = 'array' AND jsonb_array_length(hours) = 7),
  exceptions jsonb NOT NULL DEFAULT '[]'
    CHECK (jsonb_typeof(exceptions) = 'array' AND jsonb_array_length(exceptions) <= 60),
  enabled boolean NOT NULL DEFAULT true,
  user_id uuid,
  invited_at timestamptz,
  joined_at timestamptz,
  version integer NOT NULL DEFAULT 0 CHECK (version >= 0),
  created_at timestamptz NOT NULL DEFAULT statement_timestamp(),
  UNIQUE (salon_id, id),
  UNIQUE (salon_id, phone),
  FOREIGN KEY (salon_id, owner_id) REFERENCES salons(id, owner_id) ON DELETE CASCADE,
  FOREIGN KEY (user_id, phone) REFERENCES users(id, phone),
  CHECK (owner_id <> user_id),
  CHECK ((invited_at IS NULL) = (user_id IS NULL)),
  CHECK (joined_at IS NULL OR invited_at IS NOT NULL)
);
CREATE INDEX staff_login ON staff(user_id, salon_id) WHERE enabled AND user_id IS NOT NULL;
CREATE INDEX staff_registration ON staff(salon_id, created_at, id);

CREATE TABLE staff_branches (
  salon_id uuid NOT NULL,
  staff_id uuid NOT NULL,
  branch_id uuid NOT NULL,
  PRIMARY KEY (salon_id, staff_id, branch_id),
  FOREIGN KEY (salon_id, staff_id) REFERENCES staff(salon_id, id) ON DELETE CASCADE,
  FOREIGN KEY (salon_id, branch_id) REFERENCES branches(salon_id, id)
);
CREATE INDEX branch_staff ON staff_branches(salon_id, branch_id);

ALTER TABLE staff ENABLE ROW LEVEL SECURITY;
ALTER TABLE staff FORCE ROW LEVEL SECURITY;
ALTER TABLE staff_branches ENABLE ROW LEVEL SECURITY;
ALTER TABLE staff_branches FORCE ROW LEVEL SECURITY;

CREATE POLICY manage_staff ON staff USING (
  salon_id = miray_scope('salonId')::uuid AND owner_id = miray_scope('ownerId')::uuid
);
CREATE POLICY assign_branches ON staff_branches USING (
  salon_id = miray_scope('salonId')::uuid
  AND salon_id IN (SELECT id FROM salons WHERE owner_id = miray_scope('ownerId')::uuid)
);
-- The lookup used at sign-in sees only the caller's invited, enabled profiles.
-- It conveys no rights on salons, branches or billing records.
CREATE POLICY own_invitation ON staff FOR SELECT USING (
  enabled AND user_id = miray_scope('staffUserId')::uuid
  AND (miray_scope('salonId') IS NULL OR salon_id = miray_scope('salonId')::uuid)
);
