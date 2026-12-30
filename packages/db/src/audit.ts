// Auditoría de altas y retiradas. `target` es un uuid: nunca datos personales.
import type { Tx } from "./hospitals.js";
import { uuidv7 } from "./id.js";
import { auditEvent } from "./schema/core.js";

export type AuditAction =
  | "invitation.create"
  | "invitation.extend"
  | "invitation.withdraw"
  | "account.delete"
  | "enrollment.create";

export async function recordAudit(
  tx: Tx,
  event: { hospitalId: string; actorAccountId: string; action: AuditAction; target: string },
): Promise<void> {
  await tx.insert(auditEvent).values({ ...event, id: uuidv7() });
}
