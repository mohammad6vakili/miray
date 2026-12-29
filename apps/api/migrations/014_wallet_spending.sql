-- Wallet debits are linked to the immutable payment receipt, not to a bank reference.
ALTER TABLE payments
  DROP CONSTRAINT payments_source_check,
  ADD CONSTRAINT payments_source_check CHECK (source IN ('test','admin','credit','zarinpal_sandbox','wallet')),
  ADD CONSTRAINT wallet_payment_amount CHECK (source <> 'wallet' OR amount > credit_used);

ALTER TABLE sms_payments
  DROP CONSTRAINT sms_payments_source_check,
  ADD COLUMN gateway_ref text,
  ADD CONSTRAINT sms_payments_source_check CHECK (source IN ('test','gateway','zarinpal_sandbox','wallet')),
  ADD CONSTRAINT sms_gateway_payment CHECK ((source = 'zarinpal_sandbox') = (gateway_ref IS NOT NULL));
