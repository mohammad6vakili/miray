-- NULL (including after a pooled connection's first COMMIT) denies access.
CREATE FUNCTION miray_scope(key text) RETURNS text LANGUAGE sql STABLE AS $$
  SELECT NULLIF(current_setting('miray.scope', true), '')::jsonb ->> key
$$;

ALTER TABLE salons ENABLE ROW LEVEL SECURITY;
ALTER TABLE salons FORCE ROW LEVEL SECURITY;
ALTER TABLE payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE payments FORCE ROW LEVEL SECURITY;
ALTER TABLE tickets ENABLE ROW LEVEL SECURITY;
ALTER TABLE tickets FORCE ROW LEVEL SECURITY;

CREATE POLICY manage_salons ON salons USING (
  miray_scope('admin') = 'true'
  OR (owner_id = miray_scope('ownerId')::uuid
      AND (miray_scope('salonId') IS NULL OR id = miray_scope('salonId')::uuid))
);

-- Host resolution is read-only and exposes no child records.
CREATE POLICY lookup_salon ON salons FOR SELECT USING (
  slug = miray_scope('slug')
  OR (domain = miray_scope('domain') AND domain_status = 'active'
      AND plan IN ('pro', 'infinite') AND expires_at > now() AND NOT suspended)
);

-- The nested query also runs under salons RLS, including the selected salon ID.
CREATE POLICY manage_payments ON payments USING (
  miray_scope('admin') = 'true'
  OR salon_id IN (SELECT id FROM salons WHERE owner_id = miray_scope('ownerId')::uuid)
);
CREATE POLICY manage_tickets ON tickets USING (
  miray_scope('admin') = 'true'
  OR salon_id IN (SELECT id FROM salons WHERE owner_id = miray_scope('ownerId')::uuid)
);
CREATE POLICY new_contact ON tickets FOR INSERT WITH CHECK (
  miray_scope('contact') = 'true' AND salon_id IS NULL AND reply IS NULL
);
