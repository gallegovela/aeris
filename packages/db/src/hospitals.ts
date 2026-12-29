import { sql } from "drizzle-orm";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import { defaultAlias } from "./alias.js";
import { insertDefaultItinerary } from "./courses.js";
import { uuidv7 } from "./id.js";
import { account, hospital, membership } from "./schema/core.js";

export type Tx = Parameters<Parameters<NodePgDatabase["transaction"]>[0]>[0];

export class AdminsRequired extends Error {
  constructor() {
    super("AdminsRequired");
    this.name = "AdminsRequired";
  }
}

/** Busca la cuenta por correo (sin distinguir mayúsculas) o la crea sin verificar. */
export async function ensureAccount(tx: Tx, email: string): Promise<string> {
  const normalized = email.toLowerCase();
  const [existing] = await tx
    .select({ id: account.id })
    .from(account)
    .where(sql`lower(${account.email}) = ${normalized}`);
  if (existing) return existing.id;

  const id = uuidv7();
  await tx.insert(account).values({ id, email: normalized });
  return id;
}

/** El hospital nace con sus administradores en la transacción recibida (RF-HOS-03). */
export async function insertHospitalWithAdmins(
  tx: Tx,
  input: { name: string; slug: string; adminEmails: string[] },
): Promise<{ hospitalId: string; membershipIds: string[] }> {
  const emails = [...new Set(input.adminEmails.map((email) => email.trim().toLowerCase()))].filter(
    (email) => email !== "",
  );
  if (emails.length === 0) throw new AdminsRequired();

  const hospitalId = uuidv7();
  await tx
    .insert(hospital)
    .values({ id: hospitalId, name: input.name, slug: input.slug, status: "active" });
  await insertDefaultItinerary(tx, hospitalId);

  const taken = new Set<string>();
  const membershipIds: string[] = [];
  for (const email of emails) {
    const accountId = await ensureAccount(tx, email);
    const alias = defaultAlias(email, taken);
    taken.add(alias.toLowerCase());
    const id = uuidv7();
    await tx
      .insert(membership)
      .values({ id, hospitalId, accountId, alias, isAdmin: true, status: "active" });
    membershipIds.push(id);
  }
  return { hospitalId, membershipIds };
}
