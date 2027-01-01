// Decisiones de casos: dato privado. Todas filtran hospital y titular.
import { and, eq, inArray } from "drizzle-orm";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import type { Tx } from "../hospitals.js";
import { caseDecision } from "../schema/private.js";
import type { PrivateScope } from "./index.js";

type Db = NodePgDatabase | Tx;

const owned = (scope: PrivateScope) =>
  and(
    eq(caseDecision.hospitalId, scope.hospitalId),
    eq(caseDecision.membershipId, scope.ownerMembershipId),
  );

export async function findCaseDecision(
  db: Db,
  scope: PrivateScope,
  caseVersionId: string,
): Promise<{ selected: string } | null> {
  const [row] = await db
    .select({ selected: caseDecision.selected })
    .from(caseDecision)
    .where(and(owned(scope), eq(caseDecision.caseVersionId, caseVersionId)));
  return row ?? null;
}

export async function decidedVersionIds(
  db: Db,
  scope: PrivateScope,
  versionIds: readonly string[],
): Promise<Set<string>> {
  if (versionIds.length === 0) return new Set();
  const rows = await db
    .select({ caseVersionId: caseDecision.caseVersionId })
    .from(caseDecision)
    .where(and(owned(scope), inArray(caseDecision.caseVersionId, [...versionIds])));
  return new Set(rows.map((row) => row.caseVersionId));
}

/** `INSERT … ON CONFLICT DO NOTHING`; `false` si ya existía. */
export async function insertCaseDecision(
  db: Db,
  scope: PrivateScope,
  input: { caseVersionId: string; selected: string; decidedAt: Date },
): Promise<boolean> {
  const rows = await db
    .insert(caseDecision)
    .values({
      hospitalId: scope.hospitalId,
      membershipId: scope.ownerMembershipId,
      caseVersionId: input.caseVersionId,
      selected: input.selected,
      decidedAt: input.decidedAt,
    })
    .onConflictDoNothing()
    .returning({ caseVersionId: caseDecision.caseVersionId });
  return rows.length > 0;
}
