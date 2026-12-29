// Mínimo un administrador activo por hospital (RF-REG-09).
import { DomainError } from "@aeris/shared";
import { and, eq } from "drizzle-orm";
import type { Tx } from "./hospitals.js";
import { membership } from "./schema/core.js";

/**
 * Se llama dentro de la transacción que hace el cambio y antes de él, en READ
 * COMMITTED: el segundo concurrente espera el bloqueo y ve el estado nuevo.
 */
export async function assertNotLastAdmin(
  tx: Tx,
  hospitalId: string,
  membershipId: string,
  change: "suspend" | "role" | "remove",
): Promise<void> {
  // Documenta la operación: las tres se evalúan igual.
  void change;

  const admins = await tx
    .select({ id: membership.id })
    .from(membership)
    .where(
      and(
        eq(membership.hospitalId, hospitalId),
        eq(membership.isAdmin, true),
        eq(membership.status, "active"),
      ),
    )
    // Orden fijo para que dos transacciones no se interbloqueen.
    .orderBy(membership.id)
    .for("update");

  if (admins.length === 1 && admins[0]?.id === membershipId) throw new DomainError("LastAdmin");
}

function isViolation(error: unknown): boolean {
  if (typeof error !== "object" || error === null) return false;
  const { code, constraint } = error as { code?: unknown; constraint?: unknown };
  return code === "23514" && constraint === "hospital_min_admin";
}

/** Rechazo del disparador, directo o envuelto por Drizzle en `cause`. */
export function isMinAdminViolation(error: unknown): boolean {
  return isViolation(error) || (error instanceof Error && isViolation(error.cause));
}
