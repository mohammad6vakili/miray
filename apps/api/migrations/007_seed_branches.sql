-- Creating a salon has no selected salon ID yet. Only the insert trigger may
-- seed the new salon's primary branch outside a selected salon's scope.
DROP POLICY IF EXISTS seed_primary ON branches;
CREATE POLICY seed_primary ON branches FOR INSERT WITH CHECK (
  pg_trigger_depth() = 1 AND is_primary
  AND salon_id IN (SELECT id FROM salons WHERE owner_id = miray_scope('ownerId')::uuid
                    OR miray_scope('admin') = 'true')
);
CREATE OR REPLACE FUNCTION miray_seed_primary_branch() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  INSERT INTO branches(salon_id, name, phone, city, address, is_primary)
    VALUES (NEW.id, 'شعبه اول', NEW.phone, NEW.city, NEW.address, true);
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS seed_primary_branch ON salons;
CREATE TRIGGER seed_primary_branch AFTER INSERT ON salons
  FOR EACH ROW EXECUTE FUNCTION miray_seed_primary_branch();
