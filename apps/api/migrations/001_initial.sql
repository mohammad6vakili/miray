CREATE TABLE users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  phone text NOT NULL UNIQUE CHECK (phone ~ '^09[0-9]{9}$'),
  name text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE otp_requests (
  token_hash text PRIMARY KEY,
  phone text NOT NULL,
  expires_at timestamptz NOT NULL
);

CREATE TABLE sessions (
  token_hash text PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES users(id),
  host text NOT NULL,
  expires_at timestamptz NOT NULL
);
CREATE INDEX sessions_expiry ON sessions(expires_at);

CREATE TABLE salons (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL REFERENCES users(id),
  name text NOT NULL,
  slug text NOT NULL UNIQUE,
  phone text NOT NULL DEFAULT '',
  city text NOT NULL DEFAULT '',
  address text NOT NULL DEFAULT '',
  plan text CHECK (plan IN ('base', 'pro', 'infinite')),
  expires_at timestamptz,
  suspended boolean NOT NULL DEFAULT false,
  domain text,
  domain_status text CHECK (domain_status IN ('pending', 'active', 'rejected')),
  domain_note text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK ((plan IS NULL) = (expires_at IS NULL)),
  CHECK ((domain IS NULL) = (domain_status IS NULL))
);
CREATE INDEX salon_owner ON salons(owner_id);
CREATE UNIQUE INDEX unique_live_domain ON salons(domain) WHERE domain_status IN ('pending', 'active');

CREATE TABLE payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  salon_id uuid NOT NULL REFERENCES salons(id),
  actor_id uuid NOT NULL REFERENCES users(id),
  request_id text NOT NULL,
  plan text NOT NULL CHECK (plan IN ('base', 'pro', 'infinite')),
  months smallint NOT NULL CHECK (months IN (1, 3, 6, 12)),
  amount bigint NOT NULL CHECK (amount >= 0),
  source text NOT NULL CHECK (source IN ('test', 'admin')),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(salon_id, actor_id, request_id)
);
CREATE INDEX payment_history ON payments(salon_id, created_at DESC);

CREATE TABLE demos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  phone text NOT NULL,
  salon_name text NOT NULL,
  preferred_time text NOT NULL,
  done boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE tickets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  salon_id uuid REFERENCES salons(id),
  name text NOT NULL,
  phone text NOT NULL,
  message text NOT NULL,
  reply text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX salon_tickets ON tickets(salon_id, created_at DESC);
