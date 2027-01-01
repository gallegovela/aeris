// Intentos de simulacro. Único sitio que lee y escribe `attempt` y `attempt_item`:
// todo se filtra por el hospital y la membresía del titular.
import type { AttemptConfig } from "@aeris/shared";
import { and, asc, count, desc, eq } from "drizzle-orm";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import type { Tx } from "../hospitals.js";
import { questionVersion } from "../schema/content.js";
import { attempt, attemptItem } from "../schema/private.js";
import type { PrivateScope } from "./index.js";

type Db = NodePgDatabase | Tx;

export type StoredAttempt = {
  id: string;
  moduleId: string;
  status: "open" | "submitted" | "expired";
  deadlineAt: Date | null;
  createdAt: Date;
  closedAt: Date | null;
  correctCount: number | null;
  score: number | null;
};

export type StoredAttemptItem = {
  id: string;
  position: number;
  questionId: string;
  versionId: string;
  optionOrder: number[];
  selected: string | null;
};

const BATCH = 500;

const attemptColumns = {
  id: attempt.id,
  moduleId: attempt.moduleId,
  status: attempt.status,
  deadlineAt: attempt.deadlineAt,
  createdAt: attempt.createdAt,
  closedAt: attempt.closedAt,
  correctCount: attempt.correctCount,
  score: attempt.score,
};

const itemColumns = {
  id: attemptItem.id,
  position: attemptItem.position,
  questionId: attemptItem.questionId,
  versionId: attemptItem.versionId,
  optionOrder: attemptItem.optionOrder,
  selected: attemptItem.selected,
};

const ownAttempts = (scope: PrivateScope) =>
  and(
    eq(attempt.hospitalId, scope.hospitalId),
    eq(attempt.membershipId, scope.ownerMembershipId),
  );

const ownItems = (scope: PrivateScope) =>
  and(
    eq(attemptItem.hospitalId, scope.hospitalId),
    eq(attemptItem.membershipId, scope.ownerMembershipId),
  );

/** El estado lo limita `attempt_status_ck`; `numeric` llega como texto. */
const toStored = <T extends { status: string; score: string | null }>(row: T) => ({
  ...row,
  status: row.status as StoredAttempt["status"],
  score: row.score === null ? null : Number(row.score),
});

export async function insertAttempt(
  tx: Tx,
  scope: PrivateScope,
  input: {
    id: string;
    moduleId: string;
    config: AttemptConfig;
    deadlineAt: Date | null;
    now: Date;
    items: Omit<StoredAttemptItem, "selected">[];
  },
): Promise<void> {
  const own = { hospitalId: scope.hospitalId, membershipId: scope.ownerMembershipId };
  await tx.insert(attempt).values({
    ...own,
    id: input.id,
    moduleId: input.moduleId,
    config: input.config,
    deadlineAt: input.deadlineAt,
    createdAt: input.now,
  });
  for (let start = 0; start < input.items.length; start += BATCH) {
    await tx
      .insert(attemptItem)
      .values(
        input.items
          .slice(start, start + BATCH)
          .map((item) => ({ ...item, ...own, attemptId: input.id })),
      );
  }
}

const selectAttempt = (db: Db, scope: PrivateScope, attemptId: string) =>
  db
    .select(attemptColumns)
    .from(attempt)
    .where(and(ownAttempts(scope), eq(attempt.id, attemptId)));

export async function findAttempt(
  db: Db,
  scope: PrivateScope,
  attemptId: string,
): Promise<StoredAttempt | null> {
  const [row] = await selectAttempt(db, scope, attemptId);
  return row ? toStored(row) : null;
}

/** Bloquea la fila hasta el final de la transacción. */
export async function lockAttempt(
  tx: Tx,
  scope: PrivateScope,
  attemptId: string,
): Promise<StoredAttempt | null> {
  const [row] = await selectAttempt(tx, scope, attemptId).for("update");
  return row ? toStored(row) : null;
}

/** Del más reciente al más antiguo, con cuántas preguntas tiene y cuántas contestadas. */
export async function listAttemptRows(
  db: Db,
  scope: PrivateScope,
): Promise<(StoredAttempt & { total: number; answered: number })[]> {
  const rows = await db
    .select({
      ...attemptColumns,
      total: count(attemptItem.id),
      answered: count(attemptItem.selected),
    })
    .from(attempt)
    .leftJoin(
      attemptItem,
      and(
        eq(attemptItem.hospitalId, attempt.hospitalId),
        eq(attemptItem.membershipId, attempt.membershipId),
        eq(attemptItem.attemptId, attempt.id),
      ),
    )
    .where(ownAttempts(scope))
    .groupBy(attempt.id)
    .orderBy(desc(attempt.createdAt), desc(attempt.id));
  return rows.map(toStored);
}

export async function listAttemptItems(
  db: Db,
  scope: PrivateScope,
  attemptId: string,
): Promise<StoredAttemptItem[]> {
  return db
    .select(itemColumns)
    .from(attemptItem)
    .where(and(ownItems(scope), eq(attemptItem.attemptId, attemptId)))
    .orderBy(asc(attemptItem.position));
}

export async function findAttemptItem(
  db: Db,
  scope: PrivateScope,
  attemptId: string,
  itemId: string,
): Promise<StoredAttemptItem | null> {
  const [row] = await db
    .select(itemColumns)
    .from(attemptItem)
    .where(and(ownItems(scope), eq(attemptItem.attemptId, attemptId), eq(attemptItem.id, itemId)));
  return row ?? null;
}

export async function saveAttemptSelection(
  tx: Tx,
  scope: PrivateScope,
  itemId: string,
  selected: string | null,
): Promise<void> {
  await tx
    .update(attemptItem)
    .set({ selected })
    .where(and(ownItems(scope), eq(attemptItem.id, itemId)));
}

/** Solo si sigue abierto. */
export async function closeAttempt(
  tx: Tx,
  scope: PrivateScope,
  attemptId: string,
  result: {
    status: "submitted" | "expired";
    closedAt: Date;
    correctCount: number;
    score: number;
  },
): Promise<void> {
  await tx
    .update(attempt)
    .set({ ...result, score: result.score.toFixed(1) })
    .where(and(ownAttempts(scope), eq(attempt.id, attemptId), eq(attempt.status, "open")));
}

/** Módulos de los intentos propios cuya versión congelada usa ese fichero. */
export async function listAttemptImageModules(
  db: Db,
  scope: PrivateScope,
  fileId: string,
): Promise<string[]> {
  const rows = await db
    .selectDistinct({ moduleId: attempt.moduleId })
    .from(attemptItem)
    .innerJoin(
      attempt,
      and(
        eq(attempt.hospitalId, attemptItem.hospitalId),
        eq(attempt.membershipId, attemptItem.membershipId),
        eq(attempt.id, attemptItem.attemptId),
      ),
    )
    .innerJoin(
      questionVersion,
      and(
        eq(questionVersion.hospitalId, attemptItem.hospitalId),
        eq(questionVersion.id, attemptItem.versionId),
      ),
    )
    .where(and(ownItems(scope), eq(questionVersion.imageFileId, fileId)));
  return rows.map((row) => row.moduleId);
}
