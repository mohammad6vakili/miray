ALTER TABLE payments
  DROP CONSTRAINT payments_source_check,
  ADD COLUMN gateway_ref text,
  ADD CONSTRAINT payments_source_check CHECK (source IN ('test','admin','credit','zarinpal_sandbox')),
  ADD CONSTRAINT gateway_payment CHECK (
    (source='zarinpal_sandbox') = (gateway_ref IS NOT NULL)
    AND (source<>'credit' OR amount=credit_used)
  );

-- Preserve the accepted price independently of short-lived quotes. A redirect
-- is not a payment and never counts towards plan, credit or SMS entitlements.
CREATE TABLE subscription_checkouts (
  id uuid PRIMARY KEY,
  salon_id uuid NOT NULL REFERENCES salons(id),
  actor_id uuid NOT NULL REFERENCES users(id),
  request_id text NOT NULL,
  revision bigint NOT NULL,
  details jsonb NOT NULL,
  authority text NOT NULL UNIQUE,
  state text NOT NULL DEFAULT 'pending' CHECK (state IN ('pending','paid','review','failed','cancelled')),
  ref_id text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (salon_id, actor_id, request_id),
  CHECK ((state IN ('paid','review')) = (ref_id IS NOT NULL)),
  CHECK ((details->>'due')::bigint > 0)
);
ALTER TABLE subscription_checkouts ENABLE ROW LEVEL SECURITY;
ALTER TABLE subscription_checkouts FORCE ROW LEVEL SECURITY;
CREATE POLICY own_checkouts ON subscription_checkouts USING (
  actor_id = miray_scope('ownerId')::uuid
  AND salon_id = miray_scope('salonId')::uuid
  AND salon_id IN (SELECT id FROM salons WHERE owner_id=miray_scope('ownerId')::uuid)
);
