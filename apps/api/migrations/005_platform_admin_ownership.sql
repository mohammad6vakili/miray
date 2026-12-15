-- Ownership assignments, including transfers, use the platform role configured
-- for this transaction. An administrator can still manage other salons.
CREATE FUNCTION miray_validate_salon_owner() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM users WHERE id = NEW.owner_id AND phone = miray_scope('adminPhone')
  ) THEN
    RAISE EXCEPTION 'Platform administrators cannot own salons' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER validate_salon_owner
  BEFORE INSERT OR UPDATE OF owner_id ON salons
  FOR EACH ROW EXECUTE FUNCTION miray_validate_salon_owner();
