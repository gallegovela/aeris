// Logros del residente y validación docente. El hospital y el titular salen
// siempre del actor; las vistas docentes llevan solo el alias.
import {
  type AchievementRecord,
  type AchievementValues,
  deletePendingAchievement,
  findAchievement,
  findCourses,
  insertAchievement,
  listAchievementsOf,
  listHospitalAchievements,
  listResidentEnrollments,
  reviewAchievement,
  updateAchievement,
  uuidv7,
} from "@aeris/db";
import {
  type AchievementInput,
  type AchievementReviewList,
  type AchievementRow,
  type AchievementSummary,
  achievementYear,
  type Actor,
  can,
  DomainError,
  inReviewScope,
  madridToday,
  type MyAchievements,
  resolveEnrollments,
  type ReviewInput,
  type ReviewViewer,
  rolesOf,
  tutorScope,
} from "@aeris/shared";
import type { AppDeps } from "../app.js";
import { membershipOf, readerOf } from "../courses/courses.service.js";
import { assertUsableFile, deleteFile, type FilesDeps } from "../files/files.service.js";
import { logger } from "../logger.js";

export type AchievementDeps = { db: AppDeps["db"]; files: FilesDeps; now: () => Date };
type ReadDeps = Pick<AchievementDeps, "db" | "now">;

/** Campo a campo: nada de más llega a la respuesta. */
const rowOf = (record: AchievementRecord): AchievementRow => ({
  id: record.id,
  category: record.category,
  title: record.title,
  doneOn: record.doneOn,
  year: achievementYear(record.doneOn),
  description: record.description,
  status: record.status,
  reviewComment: record.reviewComment,
  proofFileId: record.fileId,
  revision: record.revision,
});

const descending = (a: number, b: number) => b - a;

/** El año actual, el elegido y los que tienen logros. */
function yearsOf(records: readonly AchievementRecord[], current: number, selected: number) {
  const years = records.map((record) => achievementYear(record.doneOn));
  return [...new Set([current, selected, ...years])].sort(descending);
}

/** Años distintos del elegido con algún logro de ese estado. */
function otherYears(
  records: readonly AchievementRecord[],
  status: AchievementRecord["status"],
  selected: number,
): { year: number; count: number }[] {
  const counts = new Map<number, number>();
  for (const record of records) {
    const year = achievementYear(record.doneOn);
    if (record.status === status && year !== selected) {
      counts.set(year, (counts.get(year) ?? 0) + 1);
    }
  }
  return [...counts.keys()]
    .sort(descending)
    .map((year) => ({ year, count: counts.get(year) ?? 0 }));
}

const currentYear = (deps: ReadDeps) => achievementYear(madridToday(deps.now()));

export async function listMine(
  deps: AchievementDeps,
  actor: Actor,
  year?: number,
): Promise<MyAchievements> {
  const { id, hospitalId } = membershipOf(actor);
  const records = await listAchievementsOf(deps.db, hospitalId, id);
  const current = currentYear(deps);
  const selected = year ?? current;
  return {
    year: selected,
    years: yearsOf(records, current, selected),
    returnedOtherYears: otherYears(records, "returned", selected),
    rows: records.filter((r) => achievementYear(r.doneOn) === selected).map(rowOf),
  };
}

export async function mySummary(
  deps: AchievementDeps,
  actor: Actor,
): Promise<AchievementSummary> {
  const { id, hospitalId } = membershipOf(actor);
  const records = await listAchievementsOf(deps.db, hospitalId, id);
  const year = currentYear(deps);
  const withStatus = (status: AchievementRecord["status"]) =>
    records.filter((record) => record.status === status);
  return {
    year,
    pending: withStatus("pending").length,
    returned: withStatus("returned").length,
    validated: withStatus("validated").filter((r) => achievementYear(r.doneOn) === year).length,
  };
}

function valuesOf(deps: AchievementDeps, input: AchievementInput): AchievementValues {
  if (input.doneOn > madridToday(deps.now())) throw new DomainError("FutureDate");
  return {
    category: input.category,
    title: input.title,
    doneOn: input.doneOn,
    description: input.description === "" ? null : input.description,
    fileId: input.proofFileId,
  };
}

const assertProof = (deps: AchievementDeps, hospitalId: string, fileId: string, owner: string) =>
  assertUsableFile(deps.db, {
    hospitalId,
    fileId,
    purpose: "achievement_proof",
    ownerMembershipId: owner,
  });

const LINK_ERRORS = { file_used: "ProofAlreadyUsed", file_missing: "NotFound" } as const;

/** El cambio ya está confirmado: un fallo aquí no hace fallar la petición. */
async function discardProof(deps: AchievementDeps, hospitalId: string, fileId: string) {
  try {
    await deleteFile(deps.files, hospitalId, fileId);
  } catch {
    logger.error({ event: "achievements.proof_cleanup_failed", fileId });
  }
}

export async function createAchievement(
  deps: AchievementDeps,
  actor: Actor,
  input: AchievementInput,
): Promise<{ id: string }> {
  const { id: membershipId, hospitalId } = membershipOf(actor);
  const values = valuesOf(deps, input);
  await assertProof(deps, hospitalId, values.fileId, membershipId);
  const id = uuidv7();
  const result = await insertAchievement(deps.db, { ...values, id, hospitalId, membershipId });
  if (result !== "inserted") throw new DomainError(LINK_ERRORS[result]);
  return { id };
}

export async function updateMine(
  deps: AchievementDeps,
  actor: Actor,
  id: string,
  input: AchievementInput,
): Promise<void> {
  const { id: membershipId, hospitalId } = membershipOf(actor);
  const found = await findAchievement(deps.db, hospitalId, id);
  if (!found || found.membershipId !== membershipId) throw new DomainError("NotFound");
  if (found.status === "validated") throw new DomainError("NotEditable");
  const values = valuesOf(deps, input);
  if (values.fileId !== found.fileId) {
    await assertProof(deps, hospitalId, values.fileId, membershipId);
  }
  const saved = await updateAchievement(deps.db, hospitalId, membershipId, id, values);
  if (saved.result === "updated") {
    if (saved.previousFileId !== values.fileId) {
      await discardProof(deps, hospitalId, saved.previousFileId);
    }
    return;
  }
  if (saved.result === "missing") throw new DomainError("NotFound");
  if (saved.result === "not_editable") throw new DomainError("NotEditable");
  throw new DomainError(LINK_ERRORS[saved.result]);
}

export async function deleteMine(deps: AchievementDeps, actor: Actor, id: string): Promise<void> {
  const { id: membershipId, hospitalId } = membershipOf(actor);
  const removed = await deletePendingAchievement(deps.db, hospitalId, membershipId, id);
  if (removed.result !== "deleted") {
    throw new DomainError(removed.result === "missing" ? "NotFound" : "NotEditable");
  }
  await discardProof(deps, hospitalId, removed.fileId);
}

/** Los logros que `viewer` puede ver en la cola, con su titular (RF-LOG-09). */
async function reviewable(
  deps: ReadDeps,
  hospitalId: string,
  viewer: ReviewViewer,
  status?: AchievementRecord["status"],
) {
  const records = await listHospitalAchievements(deps.db, hospitalId, status);
  const courses = await findCourses(deps.db, hospitalId);
  const enrollments = await listResidentEnrollments(deps.db, hospitalId);
  const today = madridToday(deps.now());
  const courseIdsOf = new Map(
    [...enrollments].map(([membershipId, stored]) => [
      membershipId,
      resolveEnrollments(stored, courses, today).map((e) => e.courseId),
    ]),
  );

  const rows = records
    .map((record) => ({ ...record, courseIds: courseIdsOf.get(record.membershipId) ?? [] }))
    .filter((record) =>
      inReviewScope(
        {
          membershipId: record.membershipId,
          status: record.memberStatus,
          courseIds: record.courseIds,
        },
        viewer,
      ),
    );
  return { rows, courses };
}

export async function listForReview(
  deps: AchievementDeps,
  actor: Actor,
  year?: number,
): Promise<AchievementReviewList> {
  const scope = readerOf(actor);
  // El residente cumple `achievement.read`, pero esta no es su pantalla.
  if (!scope.asAdmin && !(actor.membership && rolesOf(actor.membership).includes("tutor"))) {
    throw new DomainError("Forbidden");
  }
  const { hospitalId } = scope;
  const { rows, courses } = await reviewable(deps, hospitalId, {
    membershipId: scope.membershipId,
    asAdmin: scope.asAdmin,
    courseIds: tutorScope(actor).courseIds,
  });

  const current = currentYear(deps);
  const selected = year ?? current;
  const ofYear = rows.filter((row) => achievementYear(row.doneOn) === selected);
  const countOf = (status: AchievementRecord["status"]) =>
    ofYear.filter((row) => row.status === status).length;
  const names = new Map(courses.map((course) => [course.id, course.name]));

  return {
    year: selected,
    years: yearsOf(rows, current, selected),
    pendingOtherYears: otherYears(rows, "pending", selected),
    counts: {
      all: ofYear.length,
      pending: countOf("pending"),
      validated: countOf("validated"),
      returned: countOf("returned"),
    },
    rows: ofYear.map((row) => ({
      ...rowOf(row),
      alias: row.alias,
      courseNames: row.courseIds.flatMap((courseId) => names.get(courseId) ?? []),
      canReview: can(actor, "achievement.review", {
        hospitalId,
        ownerMembershipId: row.membershipId,
        courseIds: row.courseIds,
      }),
    })),
  };
}

export async function reviewOne(
  deps: AchievementDeps,
  actor: Actor,
  id: string,
  input: ReviewInput,
): Promise<void> {
  const { id: reviewerId, hospitalId } = membershipOf(actor);
  const comment = input.decision === "return" ? input.comment : null;
  if (comment === "") throw new DomainError("CommentRequired");
  const result = await reviewAchievement(deps.db, hospitalId, id, {
    revision: input.revision,
    status: input.decision === "validate" ? "validated" : "returned",
    comment,
    reviewerId,
    at: deps.now(),
  });
  if (result === "missing") throw new DomainError("NotFound");
  if (result === "validated") throw new DomainError("AlreadyReviewed");
  if (result === "changed") throw new DomainError("AchievementChanged");
}

/** «Logros por validar»: los pendientes de todos los años que alcanza `viewer`. */
export async function countPendingReview(
  deps: ReadDeps,
  hospitalId: string,
  viewer: ReviewViewer,
): Promise<number> {
  const { rows } = await reviewable(deps, hospitalId, viewer, "pending");
  return rows.length;
}
