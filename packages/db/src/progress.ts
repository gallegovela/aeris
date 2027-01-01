// Confirmaciones y avance. El avance cuenta preguntas confirmadas, no aciertos.
import { madridYear } from "@aeris/shared";
import { and, count, eq, inArray, isNull } from "drizzle-orm";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import type { Tx } from "./hospitals.js";
import { uuidv7 } from "./id.js";
import { question, questionVersion } from "./schema/content.js";
import { moduleCompletion, questionConfirmation } from "./schema/practice.js";

type Db = NodePgDatabase | Tx;

/**
 * Una confirmación por pregunta y residente. No comprueba acceso ni retirada, ni
 * escribe la respuesta: `practice` la inserta en la misma transacción si `created`.
 */
export async function recordConfirmation(
  db: Db,
  input: {
    hospitalId: string;
    membershipId: string;
    questionId: string;
    versionId: string;
    now: Date;
  },
): Promise<{ confirmationId: string; created: boolean }> {
  const [inserted] = await db
    .insert(questionConfirmation)
    .values({
      id: uuidv7(),
      hospitalId: input.hospitalId,
      membershipId: input.membershipId,
      questionId: input.questionId,
      versionId: input.versionId,
      confirmedAt: input.now,
      confirmedYear: madridYear(input.now),
    })
    .onConflictDoNothing({
      target: [questionConfirmation.membershipId, questionConfirmation.questionId],
    })
    .returning({ id: questionConfirmation.id });
  if (inserted) return { confirmationId: inserted.id, created: true };

  const [existing] = await db
    .select({ id: questionConfirmation.id })
    .from(questionConfirmation)
    .where(
      and(
        eq(questionConfirmation.hospitalId, input.hospitalId),
        eq(questionConfirmation.membershipId, input.membershipId),
        eq(questionConfirmation.questionId, input.questionId),
      ),
    );
  if (!existing) throw new Error("Confirmación no encontrada");
  return { confirmationId: existing.id, created: false };
}

/** Las preguntas retiradas salen a la vez del numerador y del total. */
export async function moduleProgress(
  db: Db,
  input: { hospitalId: string; membershipId: string; moduleId: string },
): Promise<{ done: number; total: number }> {
  const current = and(
    eq(question.hospitalId, input.hospitalId),
    eq(question.moduleId, input.moduleId),
    isNull(question.retiredAt),
  );

  const [total] = await db.select({ value: count() }).from(question).where(current);
  const [done] = await db
    .select({ value: count() })
    .from(questionConfirmation)
    .innerJoin(
      question,
      and(
        eq(question.hospitalId, questionConfirmation.hospitalId),
        eq(question.id, questionConfirmation.questionId),
      ),
    )
    .where(
      and(
        eq(questionConfirmation.hospitalId, input.hospitalId),
        eq(questionConfirmation.membershipId, input.membershipId),
        current,
      ),
    );

  return { done: done?.value ?? 0, total: total?.value ?? 0 };
}

/** Idempotente: se conserva la primera fecha de finalización. */
export async function recordModuleCompletion(
  db: Db,
  input: { hospitalId: string; membershipId: string; moduleId: string; now: Date },
): Promise<void> {
  await db
    .insert(moduleCompletion)
    .values({
      hospitalId: input.hospitalId,
      membershipId: input.membershipId,
      moduleId: input.moduleId,
      completedAt: input.now,
    })
    .onConflictDoNothing({
      target: [moduleCompletion.membershipId, moduleCompletion.moduleId],
    });
}

/**
 * Clave correcta de cada versión usada. No filtra por retirada ni por versión
 * actual: la nota se calcula sobre lo que se respondió.
 */
export async function getVersionKeys(
  db: Db,
  hospitalId: string,
  versionIds: readonly string[],
): Promise<Map<string, string>> {
  if (versionIds.length === 0) return new Map();
  const rows = await db
    .select({ id: questionVersion.id, correct: questionVersion.correct })
    .from(questionVersion)
    .where(
      and(
        eq(questionVersion.hospitalId, hospitalId),
        inArray(questionVersion.id, [...versionIds]),
      ),
    );
  return new Map(rows.map((row) => [row.id, row.correct]));
}
