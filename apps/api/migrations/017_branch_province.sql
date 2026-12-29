-- Existing city and street values cannot reliably identify a province.
ALTER TABLE salons ADD COLUMN province text NOT NULL DEFAULT '';
ALTER TABLE branches ADD COLUMN province text NOT NULL DEFAULT '';

CREATE OR REPLACE FUNCTION miray_seed_primary_branch() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  INSERT INTO branches(salon_id, name, phone, province, city, address, is_primary)
    VALUES (NEW.id, 'شعبه اول', NEW.phone, NEW.province, NEW.city, NEW.address, true);
  RETURN NEW;
END;
$$;
