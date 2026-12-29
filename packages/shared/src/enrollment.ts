// Inscripciones por curso y lo que concede una invitación (RF-CUR-02 y 07).
export type EnrollmentRole = "resident" | "tutor";

/** `courseId` es el curso ACTUAL. */
export type Enrollment = { itineraryId: string; courseId: string; role: EnrollmentRole };

export type Grant = { admin: boolean; courses: readonly Enrollment[] };

export type EnrollmentConflict = "resident_twice" | "same_course" | "admin_resident";

/** `existing` y `candidate` con curso actual. */
export function enrollmentConflict(
  isAdmin: boolean,
  existing: readonly Enrollment[],
  candidate: Enrollment,
): EnrollmentConflict | null {
  if (isAdmin && candidate.role === "resident") return "admin_resident";
  const residentTwice =
    candidate.role === "resident" &&
    existing.some((e) => e.role === "resident" && e.itineraryId === candidate.itineraryId);
  if (residentTwice) return "resident_twice";
  // Cubre residente+tutor y tutor+tutor del mismo curso.
  return existing.some((e) => e.courseId === candidate.courseId) ? "same_course" : null;
}

/** Concede algo y sus cursos no chocan entre sí. */
export function validateGrant(grant: Grant): boolean {
  if (!grant.admin && grant.courses.length === 0) return false;
  return grant.courses.every(
    (course, index) =>
      enrollmentConflict(grant.admin, grant.courses.slice(0, index), course) === null,
  );
}

export const DEFAULT_ITINERARY = {
  name: "Cirugía General y Digestiva",
  courses: ["R1", "R2", "R3", "R4", "R5"],
} as const;
