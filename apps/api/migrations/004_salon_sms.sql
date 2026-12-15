-- Paid units survive changes to the plan, the subscription credit and its expiry.
ALTER TABLE salons ADD COLUMN sms_paid bigint NOT NULL DEFAULT 0 CHECK (sms_paid BETWEEN 0 AND 9007199254740991);

CREATE TABLE sms_payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  salon_id uuid NOT NULL REFERENCES salons(id),
  actor_id uuid NOT NULL REFERENCES users(id),
  request_id uuid NOT NULL,
  quantity integer NOT NULL CHECK (quantity > 0),
  unit_price integer NOT NULL CHECK (unit_price > 0),
  amount bigint GENERATED ALWAYS AS (quantity::bigint * unit_price) STORED,
  source text NOT NULL CHECK (source IN ('test', 'gateway')),
  created_at timestamptz NOT NULL DEFAULT statement_timestamp(),
  UNIQUE(salon_id,request_id)
);
CREATE INDEX sms_payment_history ON sms_payments(salon_id,created_at DESC);

-- One durable reservation per logical dispatch. A definitive rejection releases it.
-- The provider receives the global id, never a phone number or message from this table.
CREATE TABLE sms_usage (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  salon_id uuid NOT NULL REFERENCES salons(id),
  request_id uuid NOT NULL,
  payload_hash text NOT NULL,
  free_units integer NOT NULL CHECK (free_units >= 0),
  paid_units integer NOT NULL CHECK (paid_units >= 0),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','sent','rejected')),
  created_at timestamptz NOT NULL,
  CHECK (free_units + paid_units > 0),
  UNIQUE(salon_id,request_id)
);
CREATE INDEX sms_monthly_usage ON sms_usage(salon_id,created_at)
  WHERE free_units > 0 AND status <> 'rejected';
CREATE INDEX subscription_terms ON payments(salon_id,starts_at DESC)
  WHERE cancelled_at IS NULL;

ALTER TABLE sms_payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE sms_payments FORCE ROW LEVEL SECURITY;
ALTER TABLE sms_usage ENABLE ROW LEVEL SECURITY;
ALTER TABLE sms_usage FORCE ROW LEVEL SECURITY;

CREATE POLICY sms_receipts ON sms_payments FOR SELECT USING (
  miray_scope('admin') = 'true'
  OR (salon_id = miray_scope('salonId')::uuid AND
    salon_id IN (SELECT id FROM salons WHERE owner_id=miray_scope('ownerId')::uuid))
);
CREATE POLICY sms_purchase ON sms_payments FOR INSERT WITH CHECK (
  salon_id = miray_scope('salonId')::uuid AND actor_id = miray_scope('ownerId')::uuid
  AND salon_id IN (SELECT id FROM salons WHERE owner_id=miray_scope('ownerId')::uuid)
);
CREATE POLICY salon_usage ON sms_usage USING (
  salon_id = miray_scope('salonId')::uuid
  AND salon_id IN (SELECT id FROM salons WHERE owner_id=miray_scope('ownerId')::uuid)
);
