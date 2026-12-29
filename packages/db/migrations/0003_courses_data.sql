-- Paso de `role`/`course` a itinerarios, cursos e inscripciones (#13). Los uuid
-- los genera PostgreSQL: única excepción a los v7 de la aplicación.
-- Primero: sin esto no se puede borrar `role` y los UPDATE dejarían eventos diferidos pendientes.
DROP TRIGGER membership_min_admin ON membership;
--> statement-breakpoint
INSERT INTO itinerary (id, hospital_id, name)
  SELECT gen_random_uuid(), id, 'Cirugía General y Digestiva' FROM hospital;
--> statement-breakpoint
INSERT INTO course (id, hospital_id, itinerary_id, position, name)
  SELECT gen_random_uuid(), i.hospital_id, i.id, n, 'R' || n FROM itinerary i CROSS JOIN generate_series(1, 5) AS n;
--> statement-breakpoint
UPDATE membership SET is_admin = true WHERE role = 'admin';
--> statement-breakpoint
DELETE FROM session WHERE active_membership_id IN (SELECT id FROM membership WHERE status IN ('pending', 'rejected'));
--> statement-breakpoint
DELETE FROM membership WHERE status IN ('pending', 'rejected');
--> statement-breakpoint
INSERT INTO enrollment (id, hospital_id, membership_id, itinerary_id, course_id, role, join_date)
  SELECT gen_random_uuid(), m.hospital_id, m.id, c.itinerary_id, c.id, 'resident', m.join_date
  FROM membership m JOIN course c ON c.hospital_id = m.hospital_id AND c.position = m.course
  WHERE m.role = 'resident';
--> statement-breakpoint
-- Las invitaciones antiguas no fijan curso: ninguna sigue valiendo.
UPDATE invitation SET revoked_at = now() WHERE revoked_at IS NULL;
--> statement-breakpoint
UPDATE module SET itinerary_id = i.id FROM itinerary i WHERE i.hospital_id = module.hospital_id;
--> statement-breakpoint
UPDATE module_course mc SET itinerary_id = c.itinerary_id, course_id = c.id
  FROM course c WHERE c.hospital_id = mc.hospital_id AND c.position = mc.course;
--> statement-breakpoint
UPDATE rubric r SET itinerary_id = i.id FROM itinerary i WHERE i.hospital_id = r.hospital_id;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION assert_hospital_has_admin() RETURNS trigger
LANGUAGE plpgsql SET search_path FROM CURRENT AS $$
DECLARE h uuid;
BEGIN
  IF TG_TABLE_NAME = 'hospital' THEN h := NEW.id; ELSE h := OLD.hospital_id; END IF;
  PERFORM 1 FROM hospital WHERE id = h AND status = 'active' FOR NO KEY UPDATE;
  IF FOUND AND NOT EXISTS (SELECT 1 FROM membership
       WHERE hospital_id = h AND is_admin AND status = 'active') THEN
    RAISE EXCEPTION 'hospital_without_admin' USING ERRCODE = '23514', CONSTRAINT = 'hospital_min_admin';
  END IF;
  RETURN NULL;
END $$;
--> statement-breakpoint
CREATE CONSTRAINT TRIGGER membership_min_admin AFTER UPDATE OR DELETE ON membership
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW WHEN (OLD.is_admin AND OLD.status = 'active')
  EXECUTE FUNCTION assert_hospital_has_admin();
--> statement-breakpoint
CREATE FUNCTION assert_admin_not_resident() RETURNS trigger
LANGUAGE plpgsql SET search_path FROM CURRENT AS $$
DECLARE m uuid;
BEGIN
  IF TG_TABLE_NAME = 'membership' THEN m := NEW.id; ELSE m := NEW.membership_id; END IF;
  PERFORM 1 FROM membership WHERE id = m FOR NO KEY UPDATE;
  IF EXISTS (SELECT 1 FROM membership WHERE id = m AND is_admin)
     AND EXISTS (SELECT 1 FROM enrollment WHERE membership_id = m AND role = 'resident') THEN
    RAISE EXCEPTION 'admin_cannot_be_resident' USING ERRCODE = '23514', CONSTRAINT = 'membership_admin_not_resident';
  END IF;
  RETURN NULL;
END $$;
--> statement-breakpoint
CREATE CONSTRAINT TRIGGER enrollment_admin_not_resident AFTER INSERT OR UPDATE ON enrollment
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION assert_admin_not_resident();
--> statement-breakpoint
CREATE CONSTRAINT TRIGGER membership_admin_not_resident AFTER INSERT OR UPDATE OF is_admin ON membership
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION assert_admin_not_resident();
