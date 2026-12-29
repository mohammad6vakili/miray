-- The salon row is the transaction lock for all changes to spendable funds.
-- The two balances are derived from immutable movements, in whole tomans.
CREATE TABLE wallet_entries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  salon_id uuid NOT NULL REFERENCES salons(id),
  kind text NOT NULL CHECK (kind IN ('customer','subscription','sms','hold','release','withdrawal')),
  reference_id uuid NOT NULL,
  amount bigint NOT NULL CHECK (amount BETWEEN 1 AND 9007199254740991),
  description text NOT NULL,
  ref_id text UNIQUE,
  available_delta bigint GENERATED ALWAYS AS
    (CASE WHEN kind IN ('customer','release') THEN amount WHEN kind='withdrawal' THEN 0 ELSE -amount END) STORED,
  held_delta bigint GENERATED ALWAYS AS
    (CASE WHEN kind='hold' THEN amount WHEN kind IN ('release','withdrawal') THEN -amount ELSE 0 END) STORED,
  created_at timestamptz NOT NULL DEFAULT statement_timestamp(),
  UNIQUE (kind,reference_id),
  CHECK ((kind='customer') = (ref_id IS NOT NULL))
);
CREATE UNIQUE INDEX wallet_one_resolution ON wallet_entries(reference_id) WHERE kind IN ('release','withdrawal');
CREATE INDEX wallet_history ON wallet_entries(salon_id,created_at DESC);

-- Withdrawals reference an immutable destination even after its removal from the picker.
CREATE TABLE bank_accounts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  salon_id uuid NOT NULL REFERENCES salons(id),
  bank text NOT NULL,
  holder text NOT NULL,
  iban text NOT NULL CHECK (iban ~ '^IR[0-9]{24}$'),
  created_at timestamptz NOT NULL DEFAULT statement_timestamp(),
  removed_at timestamptz,
  UNIQUE (salon_id,id)
);
CREATE UNIQUE INDEX bank_active_iban ON bank_accounts(salon_id,iban) WHERE removed_at IS NULL;

CREATE TABLE wallet_withdrawals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  salon_id uuid NOT NULL REFERENCES salons(id),
  account_id uuid NOT NULL,
  request_id uuid NOT NULL,
  requested_by uuid NOT NULL REFERENCES users(id),
  amount bigint NOT NULL CHECK (amount > 0),
  status text NOT NULL DEFAULT 'requested' CHECK (status IN ('requested','approved','rejected','paid')),
  reason text,
  file_name text,
  attachment text,
  approved_by uuid REFERENCES users(id),
  approved_at timestamptz,
  resolved_by uuid REFERENCES users(id),
  created_at timestamptz NOT NULL DEFAULT statement_timestamp(),
  updated_at timestamptz NOT NULL DEFAULT statement_timestamp(),
  UNIQUE (salon_id,request_id),
  FOREIGN KEY(salon_id,account_id) REFERENCES bank_accounts(salon_id,id),
  CHECK ((approved_at IS NULL) = (approved_by IS NULL)),
  CHECK (status='rejected' OR (status IN ('approved','paid')) = (approved_by IS NOT NULL)),
  CHECK ((status IN ('paid','rejected')) = (resolved_by IS NOT NULL)),
  CHECK ((status='rejected') = (reason IS NOT NULL)),
  CHECK (reason IS NULL OR length(trim(reason)) BETWEEN 2 AND 500),
  CHECK ((file_name IS NULL) = (attachment IS NULL)),
  CHECK (status IN ('paid','rejected') OR attachment IS NULL),
  CHECK (status <> 'paid' OR attachment IS NOT NULL)
);
CREATE INDEX wallet_requests ON wallet_withdrawals(salon_id,created_at DESC);
CREATE INDEX wallet_queue ON wallet_withdrawals(status,created_at);

-- Each public capability identifies one invoice. The payer cannot choose the
-- beneficiary, adjust the amount or create credit with a callback parameter.
CREATE TABLE payment_links (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  salon_id uuid NOT NULL,
  owner_id uuid NOT NULL,
  request_id uuid NOT NULL,
  amount bigint NOT NULL CHECK (amount > 0),
  description text NOT NULL,
  ref_id text UNIQUE,
  created_at timestamptz NOT NULL DEFAULT statement_timestamp(),
  UNIQUE(salon_id,request_id),
  UNIQUE(salon_id,id),
  FOREIGN KEY(salon_id,owner_id) REFERENCES salons(id,owner_id)
);

CREATE TABLE customer_checkouts (
  id uuid PRIMARY KEY,
  salon_id uuid NOT NULL,
  link_id uuid NOT NULL,
  authority text NOT NULL UNIQUE,
  state text NOT NULL DEFAULT 'pending' CHECK (state IN ('pending','cancelled','failed','paid','review')),
  ref_id text UNIQUE,
  created_at timestamptz NOT NULL DEFAULT statement_timestamp(),
  FOREIGN KEY(salon_id,link_id) REFERENCES payment_links(salon_id,id),
  CHECK ((state IN ('paid','review')) = (ref_id IS NOT NULL))
);
CREATE UNIQUE INDEX customer_pending ON customer_checkouts(link_id) WHERE state='pending';
CREATE INDEX customer_attempts ON customer_checkouts(salon_id,link_id);

CREATE TABLE sms_checkouts (
  id uuid PRIMARY KEY,
  salon_id uuid NOT NULL,
  actor_id uuid NOT NULL,
  request_id uuid NOT NULL,
  quantity integer NOT NULL CHECK (quantity > 0),
  unit_price integer NOT NULL CHECK (unit_price > 0),
  authority text NOT NULL UNIQUE,
  state text NOT NULL DEFAULT 'pending' CHECK (state IN ('pending','cancelled','failed','paid')),
  ref_id text UNIQUE,
  created_at timestamptz NOT NULL DEFAULT statement_timestamp(),
  UNIQUE(salon_id,request_id),
  FOREIGN KEY(salon_id,actor_id) REFERENCES salons(id,owner_id),
  CHECK ((state='paid') = (ref_id IS NOT NULL))
);

CREATE FUNCTION miray_wallet_owner(target uuid) RETURNS boolean LANGUAGE sql STABLE AS $$
  SELECT target = miray_scope('salonId')::uuid AND EXISTS (
    SELECT 1 FROM salons WHERE id = target AND owner_id = miray_scope('ownerId')::uuid
  )
$$;
ALTER TABLE wallet_entries ENABLE ROW LEVEL SECURITY;
ALTER TABLE wallet_entries FORCE ROW LEVEL SECURITY;
CREATE POLICY ledger_read ON wallet_entries FOR SELECT USING (
  miray_wallet_owner(salon_id) OR miray_scope('admin')='true'
);
CREATE POLICY ledger_record ON wallet_entries FOR INSERT WITH CHECK (
  (miray_wallet_owner(salon_id) AND kind IN ('customer','sms','subscription','hold'))
  OR (miray_scope('admin')='true' AND kind IN ('release','withdrawal'))
);

ALTER TABLE bank_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE bank_accounts FORCE ROW LEVEL SECURITY;
CREATE POLICY own_accounts ON bank_accounts USING (miray_wallet_owner(salon_id));
CREATE POLICY payout_destination ON bank_accounts FOR SELECT USING (miray_scope('admin')='true');

ALTER TABLE wallet_withdrawals ENABLE ROW LEVEL SECURITY;
ALTER TABLE wallet_withdrawals FORCE ROW LEVEL SECURITY;
CREATE POLICY own_withdrawals ON wallet_withdrawals FOR SELECT USING (
  miray_wallet_owner(salon_id) OR miray_scope('admin')='true'
);
CREATE POLICY new_withdrawal ON wallet_withdrawals FOR INSERT WITH CHECK (
  miray_wallet_owner(salon_id) AND requested_by=miray_scope('ownerId')::uuid AND status='requested'
);
CREATE POLICY review_withdrawal ON wallet_withdrawals FOR UPDATE USING (miray_scope('admin')='true');

ALTER TABLE payment_links ENABLE ROW LEVEL SECURITY;
ALTER TABLE payment_links FORCE ROW LEVEL SECURITY;
CREATE POLICY own_links ON payment_links USING (miray_wallet_owner(salon_id));
CREATE POLICY resolve_link ON payment_links FOR SELECT USING (id=miray_scope('paymentLinkId')::uuid);
CREATE POLICY link_reviews ON payment_links FOR SELECT USING (miray_scope('admin')='true');
ALTER TABLE customer_checkouts ENABLE ROW LEVEL SECURITY;
ALTER TABLE customer_checkouts FORCE ROW LEVEL SECURITY;
CREATE POLICY own_customer_checkouts ON customer_checkouts USING (miray_wallet_owner(salon_id));
CREATE POLICY customer_reviews ON customer_checkouts FOR SELECT USING (
  miray_scope('admin')='true' AND state='review'
);
ALTER TABLE sms_checkouts ENABLE ROW LEVEL SECURITY;
ALTER TABLE sms_checkouts FORCE ROW LEVEL SECURITY;
CREATE POLICY own_sms_checkouts ON sms_checkouts USING (
  miray_wallet_owner(salon_id) AND actor_id=miray_scope('ownerId')::uuid
);
