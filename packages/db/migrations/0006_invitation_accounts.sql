-- Las invitaciones activas anteriores ganan su usuario (sin verificar).
INSERT INTO account (id, email)
  SELECT gen_random_uuid(), lower(i.email) FROM invitation i
  WHERE i.revoked_at IS NULL AND i.used_at IS NULL
    AND NOT EXISTS (SELECT 1 FROM account a WHERE lower(a.email) = lower(i.email))
  GROUP BY lower(i.email);
