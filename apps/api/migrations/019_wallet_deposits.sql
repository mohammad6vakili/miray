ALTER TABLE wallet_entries
  DROP CONSTRAINT wallet_entries_kind_check,
  DROP CONSTRAINT wallet_entries_check,
  DROP COLUMN available_delta,
  ADD CONSTRAINT wallet_entries_kind_check
    CHECK (kind IN ('customer','deposit','subscription','sms','hold','release','withdrawal')),
  ADD CONSTRAINT wallet_entry_gateway_reference
    CHECK ((kind IN ('customer','deposit')) = (ref_id IS NOT NULL)),
  ADD COLUMN available_delta bigint GENERATED ALWAYS AS
    (CASE WHEN kind IN ('customer','deposit','release') THEN amount WHEN kind='withdrawal' THEN 0 ELSE -amount END) STORED;

ALTER POLICY ledger_record ON wallet_entries WITH CHECK (
  (miray_wallet_owner(salon_id) AND kind IN ('customer','deposit','sms','subscription','hold'))
  OR (miray_scope('admin')='true' AND kind IN ('release','withdrawal'))
);

-- A missing salon identifies the actor's personal wallet. Only confirmed rows
-- count towards its balance. Salon deposits also post to the salon ledger.
CREATE TABLE wallet_deposits (
  id uuid PRIMARY KEY,
  actor_id uuid NOT NULL REFERENCES users(id),
  salon_id uuid,
  request_id uuid NOT NULL,
  amount bigint NOT NULL CHECK (amount BETWEEN 100 AND 1000000000),
  authority text NOT NULL UNIQUE,
  state text NOT NULL DEFAULT 'pending' CHECK (state IN ('pending','cancelled','failed','paid')),
  ref_id text UNIQUE,
  created_at timestamptz NOT NULL DEFAULT statement_timestamp(),
  UNIQUE (actor_id,request_id),
  FOREIGN KEY (salon_id,actor_id) REFERENCES salons(id,owner_id),
  CHECK ((state='paid') = (ref_id IS NOT NULL))
);
CREATE INDEX wallet_deposit_history ON wallet_deposits(actor_id,salon_id,created_at DESC);

ALTER TABLE wallet_deposits ENABLE ROW LEVEL SECURITY;
ALTER TABLE wallet_deposits FORCE ROW LEVEL SECURITY;
CREATE POLICY own_deposits ON wallet_deposits USING (
  actor_id=miray_scope('walletUserId')::uuid AND
  (salon_id IS NULL OR miray_wallet_owner(salon_id))
);
