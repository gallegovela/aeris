// Logros y su validación. Todo filtrado por `hospital_id`.
import type {
  AchievementCategory,
  AchievementStatus,
  MembershipStatus,
  StoredEnrollment,
} from "@aeris/shared";
import { and, count, desc, eq, gte, inArray, lte, sql } from "drizzle-orm";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import { isUniqueViolation } from "./auth.js";
import type { Tx } from "./hospitals.js";
import { achievement } from "./schema/achievements.js";
import { membership } from "./schema/core.js";
import { enrollment } from "./schema/courses.js";

type Db = NodePgDatabase | Tx;

export type AchievementRecord = {
  id: string;
  hospitalId: string;
  membershipId: string;
  category: AchievementCategory;
  title: string;
  doneOn: string;
  description: string | null;
  fileId: string;
  status: AchievementStatus;
  reviewComment: string | null;
  revision: number;
};

export type AchievementValues = Pick<
  AchievementRecord,
  "category" | "title" | "doneOn" | "description" | "fileId"
>;

/** El fichero ya está en otro logro, o ya no existe. */
export type FileLinkError = "file_used" | "file_missing";

const columns = {
  id: achievement.id,
  hospitalId: achievement.hospitalId,
  membershipId: achievement.membershipId,
  category: achievement.category,
  title: achievement.title,
  doneOn: achievement.doneOn,
  description: achievement.description,
  fileId: achievement.fileId,
  status: achievement.status,
  reviewComment: achievement.reviewComment,
  revision: achievement.revision,
};

// Los valores de `category` y `status` los garantizan las restricciones de la tabla.
const typed = <T extends { category: string; status: string }>(row: T) =>
  row as T & { category: AchievementCategory; status: AchievementStatus };

const newestFirst = [desc(achievement.doneOn), desc(achievement.createdAt), desc(achievement.id)];

const byId = (hospitalId: string, id: string) =>
  and(eq(achievement.hospitalId, hospitalId), eq(achievement.id, id));

const ownById = (hospitalId: string, membershipId: string, id: string) =>
  and(byId(hospitalId, id), eq(achievement.membershipId, membershipId));

const isFileViolation = (error: unknown): boolean => {
  if (typeof error !== "object" || error === null) return false;
  const { code, constraint } = error as { code?: unknown; constraint?: unknown };
  return code === "23503" && constraint === "achievement_file_id_fk";
};

/** `null`: no es un error del enlace del fichero. */
function fileLinkError(error: unknown): FileLinkError | null {
  if (isUniqueViolation(error, "achievement_hospital_id_file_id_uq")) return "file_used";
  // Directo o envuelto por Drizzle en `cause`.
  if (isFileViolation(error) || (error instanceof Error && isFileViolation(error.cause))) {
    return "file_missing";
  }
  return null;
}

export async function findAchievement(
  db: Db,
  hospitalId: string,
  id: string,
): Promise<AchievementRecord | null> {
  const [row] = await db.select(columns).from(achievement).where(byId(hospitalId, id));
  return row ? typed(row) : null;
}

/** El estado de la membresía titular; un suspendido sale de la cola (RF-LOG-09). */
export async function findMemberStatus(
  db: Db,
  hospitalId: string,
  membershipId: string,
): Promise<MembershipStatus | null> {
  const [row] = await db
    .select({ status: membership.status })
    .from(membership)
    .where(and(eq(membership.hospitalId, hospitalId), eq(membership.id, membershipId)));
  return row ? (row.status as MembershipStatus) : null;
}

/** Todos los años, del más reciente al más antiguo. */
export async function listAchievementsOf(
  db: Db,
  hospitalId: string,
  membershipId: string,
): Promise<AchievementRecord[]> {
  const rows = await db
    .select(columns)
    .from(achievement)
    .where(
      and(eq(achievement.hospitalId, hospitalId), eq(achievement.membershipId, membershipId)),
    )
    .orderBy(...newestFirst);
  return rows.map(typed);
}

/** Todo el hospital, con alias y estado de la membresía del titular. */
export async function listHospitalAchievements(
  db: Db,
  hospitalId: string,
  status?: AchievementStatus,
): Promise<(AchievementRecord & { alias: string; memberStatus: MembershipStatus })[]> {
  const rows = await db
    .select({ ...columns, alias: membership.alias, memberStatus: membership.status })
    .from(achievement)
    .innerJoin(
      membership,
      and(
        eq(membership.hospitalId, achievement.hospitalId),
        eq(membership.id, achievement.membershipId),
      ),
    )
    .where(
      and(
        eq(achievement.hospitalId, hospitalId),
        status ? eq(achievement.status, status) : undefined,
      ),
    )
    .orderBy(...newestFirst);
  return rows.map((row) => ({
    ...typed(row),
    memberStatus: row.memberStatus as MembershipStatus,
  }));
}

/** Inscripciones como residente de todo el hospital, por membresía. */
export async function listResidentEnrollments(
  db: Db,
  hospitalId: string,
): Promise<Map<string, StoredEnrollment[]>> {
  const rows = await db
    .select({
      membershipId: enrollment.membershipId,
      itineraryId: enrollment.itineraryId,
      courseId: enrollment.courseId,
      joinDate: enrollment.joinDate,
    })
    .from(enrollment)
    .where(and(eq(enrollment.hospitalId, hospitalId), eq(enrollment.role, "resident")));

  const byMember = new Map<string, StoredEnrollment[]>();
  for (const { membershipId, ...item } of rows) {
    const list = byMember.get(membershipId) ?? [];
    list.push({ ...item, role: "resident" });
    byMember.set(membershipId, list);
  }
  return byMember;
}

export async function insertAchievement(
  db: Db,
  record: { id: string; hospitalId: string; membershipId: string } & AchievementValues,
): Promise<"inserted" | FileLinkError> {
  try {
    await db.insert(achievement).values(record);
    return "inserted";
  } catch (error) {
    const known = fileLinkError(error);
    if (known) return known;
    throw error;
  }
}

/** Vuelve a `pending`, sin comentario ni revisor. Un `validated` no se toca. */
export async function updateAchievement(
  db: Db,
  hospitalId: string,
  membershipId: string,
  id: string,
  values: AchievementValues,
): Promise<
  | { result: "updated"; previousFileId: string }
  | { result: "missing" | "not_editable" | FileLinkError }
> {
  try {
    return await db.transaction(async (tx) => {
      const [current] = await tx
        .select({ status: achievement.status, fileId: achievement.fileId })
        .from(achievement)
        .where(ownById(hospitalId, membershipId, id))
        .for("update");
      if (!current) return { result: "missing" as const };
      if (current.status === "validated") return { result: "not_editable" as const };
      await tx
        .update(achievement)
        .set({
          ...values,
          status: "pending",
          reviewComment: null,
          reviewedBy: null,
          reviewedAt: null,
          revision: sql`${achievement.revision} + 1`,
        })
        .where(ownById(hospitalId, membershipId, id));
      return { result: "updated" as const, previousFileId: current.fileId };
    });
  } catch (error) {
    const known = fileLinkError(error);
    if (known) return { result: known };
    throw error;
  }
}

/** Solo se borra un `pending`. */
export async function deletePendingAchievement(
  db: Db,
  hospitalId: string,
  membershipId: string,
  id: string,
): Promise<{ result: "deleted"; fileId: string } | { result: "missing" | "not_editable" }> {
  const [row] = await db
    .delete(achievement)
    .where(and(ownById(hospitalId, membershipId, id), eq(achievement.status, "pending")))
    .returning({ fileId: achievement.fileId });
  if (row) return { result: "deleted", fileId: row.fileId };
  const [current] = await db
    .select({ id: achievement.id })
    .from(achievement)
    .where(ownById(hospitalId, membershipId, id));
  return { result: current ? "not_editable" : "missing" };
}

/** Solo si nadie lo ha cambiado desde `revision`. */
export async function reviewAchievement(
  db: Db,
  hospitalId: string,
  id: string,
  review: {
    revision: number;
    status: "validated" | "returned";
    comment: string | null;
    reviewerId: string;
    at: Date;
  },
): Promise<"reviewed" | "missing" | "validated" | "changed"> {
  const updated = await db
    .update(achievement)
    .set({
      status: review.status,
      reviewComment: review.comment,
      reviewedBy: review.reviewerId,
      reviewedAt: review.at,
      revision: sql`${achievement.revision} + 1`,
    })
    .where(
      and(
        byId(hospitalId, id),
        eq(achievement.revision, review.revision),
        inArray(achievement.status, ["pending", "returned"]),
      ),
    )
    .returning({ id: achievement.id });
  if (updated.length > 0) return "reviewed";
  const current = await findAchievement(db, hospitalId, id);
  if (!current) return "missing";
  return current.status === "validated" ? "validated" : "changed";
}

/**
 * Contrato con `ranking` (RF-LOG-16): validados por año natural de `done_on`.
 * Incluye todas las membresías; quién entra en el ranking lo decide esa pieza.
 */
export async function countValidatedAchievements(
  db: Db,
  hospitalId: string,
  year: number,
): Promise<{ membershipId: string; counts: Partial<Record<AchievementCategory, number>> }[]> {
  const rows = await db
    .select({
      membershipId: achievement.membershipId,
      category: achievement.category,
      total: count(),
    })
    .from(achievement)
    .where(
      and(
        eq(achievement.hospitalId, hospitalId),
        eq(achievement.status, "validated"),
        gte(achievement.doneOn, `${year}-01-01`),
        lte(achievement.doneOn, `${year}-12-31`),
      ),
    )
    .groupBy(achievement.membershipId, achievement.category);

  const byMember = new Map<string, Partial<Record<AchievementCategory, number>>>();
  for (const { membershipId, category, total } of rows) {
    const counts = byMember.get(membershipId) ?? {};
    counts[category as AchievementCategory] = total;
    byMember.set(membershipId, counts);
  }
  return [...byMember].map(([membershipId, counts]) => ({ membershipId, counts }));
}
