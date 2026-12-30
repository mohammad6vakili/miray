-- Bind workspace sessions to the salon as well as the hostname. A domain may
-- later be detached and connected to another salon.
DELETE FROM sessions WHERE customer;
ALTER TABLE sessions
  ADD COLUMN tenant_id uuid REFERENCES salons(id) ON DELETE CASCADE,
  ADD CONSTRAINT customer_session_tenant CHECK (NOT customer OR tenant_id IS NOT NULL);
CREATE INDEX session_tenant ON sessions(tenant_id) WHERE tenant_id IS NOT NULL;
