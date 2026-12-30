// Promoción de curso por aniversario de incorporación (RF-REG-05, RF-CUR-03).
import type { Enrollment, EnrollmentRole } from "./enrollment.js";

export type CourseRef = { id: string; itineraryId: string; position: number };
export type StoredEnrollment = {
  courseId: string;
  role: EnrollmentRole;
  joinDate: string | null;
};

/**
 * Aniversarios cumplidos (≥ 0, sin tope). Un 29-02 cumple años el 01-03 en los
 * años no bisiestos (lo da la comparación de `MM-DD`). Una fecha futura da 0.
 */
export function anniversariesSince(joinDate: string, today: string): number {
  const years = Number(today.slice(0, 4)) - Number(joinDate.slice(0, 4));
  return Math.max(0, today.slice(5) >= joinDate.slice(5) ? years : years - 1);
}

/** Cursos del itinerario de `courseId`, en orden, y el lugar que ocupa en él. */
function itineraryOf(courseId: string, courses: readonly CourseRef[]) {
  const course = courses.find((c) => c.id === courseId);
  if (!course) throw new RangeError("Curso desconocido");
  const ordered = courses
    .filter((c) => c.itineraryId === course.itineraryId)
    .sort((a, b) => a.position - b.position);
  return { course, ordered, index: ordered.findIndex((c) => c.id === courseId) };
}

/**
 * `courses`: cursos del hospital; avanza por `position` dentro del itinerario de
 * `courseId`, con tope en el último.
 */
export function currentCourseId(
  courseId: string,
  joinDate: string | null,
  courses: readonly CourseRef[],
  today: string,
): string {
  const { ordered, index } = itineraryOf(courseId, courses);
  if (joinDate === null) return courseId;
  const target = Math.min(ordered.length - 1, index + anniversariesSince(joinDate, today));
  return ordered[target]?.id ?? courseId;
}

/**
 * Curso a guardar para estar hoy en `courseId`; `null` si la fecha no encaja
 * (antes del primero).
 */
export function courseIdAtJoin(
  courseId: string,
  joinDate: string | null,
  courses: readonly CourseRef[],
  today: string,
): string | null {
  const { ordered, index } = itineraryOf(courseId, courses);
  if (joinDate === null) return courseId;
  const target = index - anniversariesSince(joinDate, today);
  return ordered[target]?.id ?? null;
}

/** Fila de una invitación: `courseId` era el curso concedido el día `grantedOn`. */
export type InvitedCourse = {
  itineraryId: string;
  courseId: string;
  role: EnrollmentRole;
  grantedOn: string;
};

/** Curso a guardar en la inscripción. Tutor o sin fecha: `courseId`. */
export function invitedStoredCourseId(
  item: InvitedCourse,
  joinDate: string | null,
  courses: readonly CourseRef[],
): string {
  if (item.role !== "resident") return item.courseId;
  return courseIdAtJoin(item.courseId, joinDate, courses, item.grantedOn) ?? item.courseId;
}

/** Curso que tendría hoy al aceptar. */
export function invitedCourseId(
  item: InvitedCourse,
  joinDate: string | null,
  courses: readonly CourseRef[],
  today: string,
): string {
  if (item.role !== "resident") return item.courseId;
  const stored = invitedStoredCourseId(item, joinDate, courses);
  return currentCourseId(stored, joinDate, courses, today);
}

/**
 * ÚNICA función de curso actual: la usan la sesión, `/api/me` y el alcance del
 * tutor. Las inscripciones de tutor no avanzan.
 */
export function resolveEnrollments(
  stored: readonly StoredEnrollment[],
  courses: readonly CourseRef[],
  today: string,
): Enrollment[] {
  return stored.map(({ courseId, role, joinDate }) => {
    const { course } = itineraryOf(courseId, courses);
    return {
      itineraryId: course.itineraryId,
      courseId:
        role === "resident" ? currentCourseId(courseId, joinDate, courses, today) : courseId,
      role,
    };
  });
}
