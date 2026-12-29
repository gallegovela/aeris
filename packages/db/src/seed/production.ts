import { eq, sql } from "drizzle-orm";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import { ensureAccount, insertHospitalWithAdmins, type Tx } from "../hospitals.js";
import { hospital, platformRoleAssignment } from "../schema/core.js";

type Outcome = "created" | "exists";
type SeedEnv = { SEED_HOSPITAL_ADMINS?: string; PLATFORM_BOOTSTRAP_EMAIL?: string };

const EMAIL = /^[^\s@,]+@[^\s@,]+\.[^\s@,]+$/;

/** Los mensajes nombran la variable, nunca su valor. */
function emailsFrom(env: SeedEnv, key: keyof SeedEnv): string[] {
  const emails = (env[key] ?? "")
    .split(",")
    .map((email) => email.trim().toLowerCase())
    .filter((email) => email !== "");
  if (emails.length === 0) throw new Error(`Falta ${key}`);
  if (!emails.every((email) => EMAIL.test(email))) throw new Error(`Correo no válido en ${key}`);
  return emails;
}

async function seedHospital(tx: Tx, env: SeedEnv): Promise<Outcome> {
  const existing = await tx
    .select({ id: hospital.id })
    .from(hospital)
    .where(eq(hospital.slug, "valme"));
  if (existing.length > 0) return "exists";

  await insertHospitalWithAdmins(tx, {
    name: "Hospital Universitario de Valme",
    slug: "valme",
    adminEmails: emailsFrom(env, "SEED_HOSPITAL_ADMINS"),
  });
  return "created";
}

async function seedPlatformAdmin(tx: Tx, env: SeedEnv): Promise<Outcome> {
  const existing = await tx
    .select({ accountId: platformRoleAssignment.accountId })
    .from(platformRoleAssignment)
    .limit(1);
  if (existing.length > 0) return "exists";

  const [email, ...rest] = emailsFrom(env, "PLATFORM_BOOTSTRAP_EMAIL");
  if (!email || rest.length > 0) throw new Error("Correo no válido en PLATFORM_BOOTSTRAP_EMAIL");
  await tx
    .insert(platformRoleAssignment)
    .values({ accountId: await ensureAccount(tx, email), role: "platform_admin" });
  return "created";
}

/** Valme, sus administradores y la cuenta de plataforma; nunca datos ficticios. */
export async function seedProduction(
  db: NodePgDatabase,
  env: SeedEnv,
): Promise<{ hospital: Outcome; platformAdmin: Outcome }> {
  return db.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended('aeris:seed', 0))`);
    return {
      hospital: await seedHospital(tx, env),
      platformAdmin: await seedPlatformAdmin(tx, env),
    };
  });
}
