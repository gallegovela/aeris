// Datos del seguimiento docente. Todo filtrado por `hospital_id`; sin nombres ni
// correos, y aquí no se importa nada privado.
import { and, eq, sql } from "drizzle-orm";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import type { Tx } from "./hospitals.js";
import { question } from "./schema/content.js";
import { membership } from "./schema/core.js";
import { enrollment } from "./schema/courses.js";
import { questionConfirmation } from "./schema/practice.js";

type Db = NodePgDatabase | Tx;

/** Membresías `active` con inscripción de residente, una fila por inscripción. */
export async function listTrackedResidents(
  db: Db,
  hospitalId: string,
): Promise<
  {
    membershipId: string;
    alias: string;
    /** El guardado, no el actual. */
    courseId: string;
    joinDate: string | null;
  }[]
> {
  return db
    .select({
      membershipId: membership.id,
      alias: membership.alias,
      courseId: enrollment.courseId,
      joinDate: enrollment.joinDate,
    })
    .from(enrollment)
    .innerJoin(
      membership,
      and(
        eq(membership.hospitalId, enrollment.hospitalId),
        eq(membership.id, enrollment.membershipId),
      ),
    )
    .where(
      and(
        eq(enrollment.hospitalId, hospitalId),
        eq(enrollment.role, "resident"),
        eq(membership.status, "active"),
      ),
    );
}

/**
 * Una fila por residente y módulo empezado; `done` cuenta solo las preguntas
 * vigentes. No une `enrollment`: nadie cuenta dos veces.
 */
export async function countConfirmationsByMembershipModule(
  db: Db,
  hospitalId: string,
): Promise<{ membershipId: string; moduleId: string; done: number }[]> {
  return db
    .select({
      membershipId: questionConfirmation.membershipId,
      moduleId: question.moduleId,
      done: sql<number>`count(*) filter (where ${question.retiredAt} is null)`.mapWith(Number),
    })
    .from(questionConfirmation)
    .innerJoin(
      question,
      and(
        eq(question.hospitalId, questionConfirmation.hospitalId),
        eq(question.id, questionConfirmation.questionId),
      ),
    )
    .where(eq(questionConfirmation.hospitalId, hospitalId))
    .groupBy(questionConfirmation.membershipId, question.moduleId);
}
