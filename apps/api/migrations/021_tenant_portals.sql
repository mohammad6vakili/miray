ALTER TABLE salons DROP CONSTRAINT IF EXISTS salons_one_per_owner;
CREATE INDEX IF NOT EXISTS salon_owner ON salons(owner_id);

ALTER TABLE sessions ADD COLUMN customer boolean NOT NULL DEFAULT false;
ALTER TABLE staff DROP CONSTRAINT staff_check;
ALTER TABLE staff ADD CONSTRAINT staff_owner_provider CHECK (owner_id <> user_id OR kind = 'provider');

CREATE TABLE salon_customers (
  salon_id uuid NOT NULL REFERENCES salons(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (salon_id, user_id)
);
ALTER TABLE salon_customers ENABLE ROW LEVEL SECURITY;
ALTER TABLE salon_customers FORCE ROW LEVEL SECURITY;
CREATE POLICY own_customer_membership ON salon_customers USING (
  salon_id = miray_scope('salonId')::uuid AND user_id = miray_scope('customerUserId')::uuid
);

CREATE TABLE salon_launches (
  token_hash text PRIMARY KEY,
  salon_id uuid NOT NULL,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (salon_id, user_id) REFERENCES salons(id, owner_id) ON DELETE CASCADE,
  host text NOT NULL,
  onboarding_session text NOT NULL REFERENCES sessions(token_hash) ON DELETE CASCADE,
  expires_at timestamptz NOT NULL DEFAULT now() + interval '5 minutes'
);
CREATE INDEX salon_launch_owner ON salon_launches(user_id);
ALTER TABLE salon_launches ENABLE ROW LEVEL SECURITY;
ALTER TABLE salon_launches FORCE ROW LEVEL SECURITY;
CREATE POLICY issue_salon_launch ON salon_launches USING (user_id = miray_scope('ownerId')::uuid);
CREATE POLICY redeem_salon_launch ON salon_launches USING (token_hash = miray_scope('launchHash'));

ALTER TABLE otp_requests DROP CONSTRAINT otp_requests_purpose_check;
ALTER TABLE otp_requests ADD CONSTRAINT otp_requests_purpose_check CHECK (purpose IN ('signup','reset','customer'));
