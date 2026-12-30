// Datos que cada persona modifica de sí misma.
import { and, eq } from "drizzle-orm";
import type { Tx } from "./hospitals.js";
import { account, membership } from "./schema/core.js";

/** Nombre y apellidos son de la cuenta, comunes a todos sus hospitales. */
export async function updateAccountNames(
  tx: Tx,
  accountId: string,
  names: { firstName: string; lastName: string },
): Promise<void> {
  await tx
    .update(account)
    .set({ firstName: names.firstName, lastName: names.lastName })
    .where(eq(account.id, accountId));
}

export async function updateAlias(
  tx: Tx,
  hospitalId: string,
  membershipId: string,
  alias: string,
): Promise<void> {
  await tx
    .update(membership)
    .set({ alias })
    .where(and(eq(membership.hospitalId, hospitalId), eq(membership.id, membershipId)));
}
