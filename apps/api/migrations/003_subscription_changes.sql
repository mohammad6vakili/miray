-- Store one prepaid successor. The paid-through boundary, not a background job,
-- decides when it becomes current, even while a salon is suspended.
ALTER TABLE salons
  ADD COLUMN next_plan text CHECK (next_plan IN ('base','pro','infinite')),
  ADD COLUMN next_expires_at timestamptz,
  ADD COLUMN next_payment_id uuid,
  ADD COLUMN next_amount bigint,
  ADD COLUMN billing_credit bigint NOT NULL DEFAULT 0 CHECK (billing_credit >= 0),
  ADD COLUMN billing_version bigint NOT NULL DEFAULT 0,
  ADD CONSTRAINT scheduled_period CHECK (
    (num_nonnulls(next_plan,next_expires_at,next_payment_id,next_amount) = 0)
    OR (num_nonnulls(next_plan,next_expires_at,next_payment_id,next_amount) = 4
        AND plan IS NOT NULL AND expires_at < next_expires_at AND next_amount > 0)
  );

ALTER TABLE payments
  DROP CONSTRAINT payments_months_check,
  ADD COLUMN action text CHECK (action IN ('purchase','renew','upgrade','downgrade','grant')),
  ADD COLUMN previous_plan text CHECK (previous_plan IN ('base','pro','infinite')),
  ADD COLUMN starts_at timestamptz,
  ADD COLUMN expires_at timestamptz,
  ADD COLUMN credit_used bigint NOT NULL DEFAULT 0 CHECK (credit_used BETWEEN 0 AND amount),
  ADD COLUMN cancelled_at timestamptz,
  ADD COLUMN quote_id uuid UNIQUE,
  ADD COLUMN monthly_rate integer CHECK (monthly_rate > 0),
  ADD CONSTRAINT payment_period CHECK (
    CASE WHEN action='upgrade' THEN months = 0 ELSE months IN (1,3,6,12) END
  ),
  ADD CONSTRAINT period_order CHECK (expires_at > starts_at),
  ADD CONSTRAINT cancel_prepaid_only CHECK (cancelled_at IS NULL OR
    (action='downgrade' AND cancelled_at < starts_at)),
  ADD UNIQUE (salon_id,id);

ALTER TABLE salons ADD CONSTRAINT next_payment_matches_salon
  FOREIGN KEY (id,next_payment_id) REFERENCES payments(salon_id,id);

-- A quote does not grant access. It binds a review screen to one owner and one
-- subscription revision, including the amount, rate and validity window.
CREATE TABLE subscription_quotes (
  id uuid PRIMARY KEY,
  salon_id uuid NOT NULL REFERENCES salons(id),
  actor_id uuid NOT NULL REFERENCES users(id),
  revision bigint NOT NULL,
  valid_until timestamptz NOT NULL,
  details jsonb NOT NULL
);
CREATE INDEX quote_cleanup ON subscription_quotes(salon_id, valid_until);
ALTER TABLE subscription_quotes ENABLE ROW LEVEL SECURITY;
ALTER TABLE subscription_quotes FORCE ROW LEVEL SECURITY;
CREATE POLICY own_quotes ON subscription_quotes USING (
  actor_id = miray_scope('ownerId')::uuid
  AND salon_id = miray_scope('salonId')::uuid
  AND salon_id IN (SELECT id FROM salons WHERE owner_id=miray_scope('ownerId')::uuid)
);

CREATE FUNCTION miray_current_plan(tier text, expiry timestamptz, upcoming text)
RETURNS text LANGUAGE sql STABLE AS $$
  SELECT CASE WHEN upcoming IS NOT NULL AND expiry <= statement_timestamp() THEN upcoming ELSE tier END
$$;

-- Keep tenant host resolution in sync with the paid boundary. Only a server
-- domain lookup supplies the list of entitled plans in its transaction scope.
ALTER POLICY lookup_salon ON salons USING (
  slug = miray_scope('slug')
  OR (domain = miray_scope('domain') AND domain_status='active'
      AND NOT suspended AND coalesce(next_expires_at,expires_at) > statement_timestamp()
      AND miray_current_plan(plan, expires_at, next_plan) = ANY(string_to_array(miray_scope('domainPlans'), ',')))
);
