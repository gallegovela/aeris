// Panel del curso: cursos gestionados, alumnos, invitaciones e inscripción
// directa. El hospital y la membresía salen siempre del actor.
import {
  addEnrollment,
  type CourseRecord,
  findCourses,
  findMemberByEmail,
  isUniqueViolation,
  listInvitations,
  listResidents,
  recordAudit,
} from "@aeris/db";
import {
  type Actor,
  canInvite,
  courseIdAtJoin,
  type CoursesResponse,
  currentCourseId,
  DomainError,
  type EnrollMember,
  invitedCourseId,
  type InvitationsResponse,
  madridToday,
  managedCourseIds,
  type StudentsResponse,
} from "@aeris/shared";
import type { AppDeps } from "../app.js";

export type CourseDeps = Pick<AppDeps, "db"> & { now: () => Date };

export function membershipOf(actor: Actor): NonNullable<Actor["membership"]> {
  if (!actor.membership) throw new DomainError("Forbidden");
  return actor.membership;
}

/** El curso debe ser del hospital de la sesión. */
export async function loadCourse(
  db: Parameters<typeof findCourses>[0],
  hospitalId: string,
  courseId: string,
): Promise<{ course: CourseRecord; courses: CourseRecord[] }> {
  const courses = await findCourses(db, hospitalId);
  const course = courses.find((c) => c.id === courseId);
  if (!course) throw new DomainError("NotFound");
  return { course, courses };
}

export async function listCourses(deps: CourseDeps, actor: Actor): Promise<CoursesResponse> {
  const courses = await findCourses(deps.db, membershipOf(actor).hospitalId);
  const managed = new Set(managedCourseIds(actor, courses));
  return { courses: courses.filter((course) => managed.has(course.id)) };
}

/** Residentes cuyo curso actual es ese. */
export async function listStudents(
  deps: CourseDeps,
  actor: Actor,
  courseId: string,
): Promise<StudentsResponse> {
  const { hospitalId, isAdmin } = membershipOf(actor);
  const { course, courses } = await loadCourse(deps.db, hospitalId, courseId);
  const today = madridToday(deps.now());
  const residents = await listResidents(deps.db, hospitalId, course.itineraryId);
  const students = residents
    .filter((r) => currentCourseId(r.courseId, r.joinDate, courses, today) === courseId)
    .sort((a, b) => a.alias.localeCompare(b.alias, "es"))
    // Campo a campo: el nombre y el correo solo salen hacia administradores.
    .map(({ membershipId, alias, status, firstName, lastName, email }) => ({
      membershipId,
      alias,
      status,
      ...(isAdmin ? { firstName, lastName, email } : {}),
    }));
  return { students };
}

/** El administrador ve todas; el tutor, las que creó. Primero las pendientes. */
export async function listCourseInvitations(
  deps: CourseDeps,
  actor: Actor,
  courseId: string,
): Promise<InvitationsResponse> {
  const { id, hospitalId, isAdmin } = membershipOf(actor);
  const { courses } = await loadCourse(deps.db, hospitalId, courseId);
  const today = madridToday(deps.now());
  const found = await listInvitations(deps.db, hospitalId, isAdmin ? {} : { createdBy: id });
  const invitations: InvitationsResponse["invitations"] = found.flatMap((invitation) => {
    const pending = invitation.usedAt === null;
    return invitation.courses.flatMap((item) => {
      const current = pending
        ? invitedCourseId(item, invitation.joinDate, courses, today)
        : item.courseId;
      if (current !== courseId) return [];
      return [
        {
          id: invitation.id,
          email: invitation.email,
          alias: invitation.alias,
          role: item.role,
          status: pending ? ("pending" as const) : ("accepted" as const),
          withdrawable:
            pending && canInvite(actor, { admin: false, courses: [{ ...item, courseId }] }),
        },
      ];
    });
  });
  // La ordenación es estable: dentro de cada grupo se conserva la fecha.
  invitations.sort((a, b) => Number(a.status === "accepted") - Number(b.status === "accepted"));
  return { invitations };
}

/** Inscribe a quien ya es miembro, sin invitación (RF-PER-06). */
export async function enrollMember(
  deps: CourseDeps,
  actor: Actor,
  courseId: string,
  input: EnrollMember,
): Promise<{ enrollmentId: string }> {
  const { hospitalId } = membershipOf(actor);
  const today = madridToday(deps.now());
  try {
    return await deps.db.transaction(async (tx) => {
      const { courses } = await loadCourse(tx, hospitalId, courseId);
      const member = await findMemberByEmail(tx, hospitalId, input.email);
      if (!member) throw new DomainError("NotFound");
      if (member.status === "suspended") throw new DomainError("MemberSuspended");

      const joinDate = input.role === "resident" ? (input.joinDate ?? null) : null;
      const storedCourseId = courseIdAtJoin(courseId, joinDate, courses, today);
      if (storedCourseId === null) throw new DomainError("CourseMismatch");

      const enrollmentId = await addEnrollment(
        tx,
        {
          hospitalId,
          membershipId: member.id,
          courseId: storedCourseId,
          role: input.role,
          joinDate,
        },
        today,
      );
      await recordAudit(tx, {
        hospitalId,
        actorAccountId: actor.accountId,
        action: "enrollment.create",
        target: enrollmentId,
      });
      return { enrollmentId };
    });
  } catch (error) {
    if (
      isUniqueViolation(error, "enrollment_resident_uq") ||
      isUniqueViolation(error, "enrollment_tutor_uq")
    ) {
      throw new DomainError("EnrollmentConflict");
    }
    throw error;
  }
}
