-- Pre-existing destinations have no card on file. The IBAN remains the payout address.
ALTER TABLE bank_accounts
  ADD COLUMN card_last4 text CHECK (card_last4 ~ '^[0-9]{4}$');
