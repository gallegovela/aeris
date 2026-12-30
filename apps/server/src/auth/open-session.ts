// Regla de acceso y sesión, la misma para el enlace y para los proveedores externos.
import {
  canReceiveLink,
  createSession,
  deleteSession,
  ensureAccount,
  findMemberships,
  markEmailVerified,
  type Tx,
} from "@aeris/db";
import { sql } from "drizzle-orm";
import { sessionExpiry } from "./session.js";
import { hashToken } from "./tokens.js";

/** `false`: el correo no tiene acceso; no escribe nada. Se llama dentro de una transacción. */
export async function openSession(
  tx: Tx,
  i: { email: string; previousSession: string | undefined; sessionHash: string; now: Date },
): Promise<boolean> {
  if (!(await canReceiveLink(tx, i.email))) return false;

  const key = `aeris:account:${i.email.toLowerCase()}`;
  await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${key}, 0))`);
  const accountId = await ensureAccount(tx, i.email);
  await markEmailVerified(tx, accountId, i.now);
  if (i.previousSession) await deleteSession(tx, hashToken(i.previousSession));

  const active = (await findMemberships(tx, accountId)).filter((m) => m.status === "active");
  const [only] = active;
  await createSession(tx, {
    idHash: i.sessionHash,
    accountId,
    active:
      active.length === 1 && only
        ? { hospitalId: only.hospitalId, membershipId: only.id }
        : null,
    createdAt: i.now,
    expiresAt: sessionExpiry(i.now, i.now),
    lastSeenAt: i.now,
  });
  return true;
}
