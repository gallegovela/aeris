// Acceso a un módulo (RF-MOD-06). Es la única regla: `practice`,
// `clinical-cases` y `library` la reutilizan.
import { type Actor, can, readScope, tutorScope } from "./permissions.js";

export type ModuleTarget = {
  hospitalId: string;
  itineraryId: string;
  published: boolean;
  courseIds: readonly string[];
  residentIds: readonly string[];
};

export type ModuleAccess = {
  visible: boolean;
  staff: boolean;
  canEdit: boolean;
  asResident: boolean;
};

/** Publicado, con alguna inscripción de residente y: su curso, asignación individual o empezado. */
export function isAssigned(
  module: Pick<ModuleTarget, "published" | "courseIds" | "residentIds">,
  /** `courseIds`: los actuales, como residente. */
  resident: { membershipId: string; courseIds: readonly string[] },
  started: boolean,
): boolean {
  return (
    module.published &&
    resident.courseIds.length > 0 &&
    (resident.courseIds.some((id) => module.courseIds.includes(id)) ||
      module.residentIds.includes(resident.membershipId) ||
      started)
  );
}

/** `started`: tiene alguna pregunta confirmada del módulo. Las fechas no intervienen. */
export function moduleAccess(actor: Actor, module: ModuleTarget, started: boolean): ModuleAccess {
  const scope = readScope(actor);
  if (!scope || scope.hospitalId !== module.hospitalId) {
    return { visible: false, staff: false, canEdit: false, asResident: false };
  }

  const { membership } = actor;
  const own =
    membership?.status === "active" && membership.hospitalId === module.hospitalId
      ? membership
      : null;
  const staff =
    scope.asAdmin ||
    (own !== null && tutorScope(actor).itineraryIds.includes(module.itineraryId));

  const myCourses =
    own?.enrollments.filter((e) => e.role === "resident").map((e) => e.courseId) ?? [];
  const asResident =
    own !== null && isAssigned(module, { membershipId: own.id, courseIds: myCourses }, started);

  const canEdit = can(actor, "module.write", {
    hospitalId: module.hospitalId,
    itineraryId: module.itineraryId,
  });

  return { visible: staff || asResident, staff, canEdit, asResident };
}
