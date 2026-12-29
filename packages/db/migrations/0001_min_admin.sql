-- Mínimo un administrador activo por hospital (CA-PLAT-19). El bloqueo de la fila
-- del hospital solo lo garantiza en READ COMMITTED.
CREATE FUNCTION assert_hospital_has_admin() RETURNS trigger
LANGUAGE plpgsql SET search_path FROM CURRENT AS $$
DECLARE h uuid;
BEGIN
  IF TG_TABLE_NAME = 'hospital' THEN h := NEW.id; ELSE h := OLD.hospital_id; END IF;
  PERFORM 1 FROM hospital WHERE id = h AND status = 'active' FOR NO KEY UPDATE;
  IF FOUND AND NOT EXISTS (SELECT 1 FROM membership
       WHERE hospital_id = h AND role = 'admin' AND status = 'active') THEN
    RAISE EXCEPTION 'hospital_without_admin' USING ERRCODE = '23514', CONSTRAINT = 'hospital_min_admin';
  END IF;
  RETURN NULL;
END $$;
--> statement-breakpoint
CREATE CONSTRAINT TRIGGER membership_min_admin AFTER UPDATE OR DELETE ON membership
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW
  WHEN (OLD.role = 'admin' AND OLD.status = 'active')
  EXECUTE FUNCTION assert_hospital_has_admin();
--> statement-breakpoint
CREATE CONSTRAINT TRIGGER hospital_min_admin AFTER INSERT OR UPDATE OF status ON hospital
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION assert_hospital_has_admin();
