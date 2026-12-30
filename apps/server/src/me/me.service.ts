import {
  type CourseRecord,
  type EnrollmentRecord,
  findAccount,
  findCourses,
  findEnrollments,
  findInvitations,
  findMemberships,
  type InvitationRecord,
  isUniqueViolation,
  listActiveHospitals,
  type MembershipRecord,
  updateAccountNames,
  updateAlias,
} from "@aeris/db";
import {
  type Actor,
  DomainError,
  type EnrollmentView,
  invitedCourseId,
  madridToday,
  type MeResponse,
  type MembershipView,
  type ProfileUpdate,
  resolveEnrollments,
} from "@aeris/shared";
import type { AppDeps } from "../app.js";

type Db = Parameters<typeof findCourses>[0];

function courseOf(courses: readonly CourseRecord[], courseId: string): CourseRecord {
  const found = courses.find((c) => c.id === courseId);
  if (!found) throw new RangeError("Curso desconocido");
  return found;
}

/** Orden: itinerario, posición del curso (el de `courses`) y rol. */
function sortByCourse<T extends { courseId: string; role: string }>(
  items: T[],
  courses: readonly CourseRecord[],
): T[] {
  const rank = new Map(courses.map((c, index) => [c.id, index]));
  return items.sort(
    (a, b) =>
      (rank.get(a.courseId) ?? 0) - (rank.get(b.courseId) ?? 0) || a.role.localeCompare(b.role),
  );
}

function toEnrollmentViews(
  stored: readonly EnrollmentRecord[],
  courses: readonly CourseRecord[],
  today: string,
): EnrollmentView[] {
  // `resolveEnrollments` conserva el orden de entrada.
  const current = resolveEnrollments(stored, courses, today);
  const views = current.map(({ itineraryId, courseId, role }, index) => {
    const course = courseOf(courses, courseId);
    return {
      itineraryId,
      itineraryName: course.itineraryName,
      courseId,
      courseName: course.name,
      role,
      joinDate: stored[index]?.joinDate ?? null,
    };
  });
  return sortByCourse(views, courses);
}

export async function toMembershipView(
  db: Db,
  record: Pick<MembershipRecord, "id" | "hospitalId" | "alias" | "isAdmin" | "status">,
  today: string,
): Promise<MembershipView> {
  const { id, hospitalId, alias, isAdmin, status } = record;
  const stored = await findEnrollments(db, hospitalId, id);
  const courses = await findCourses(db, hospitalId);
  return {
    id,
    hospitalId,
    alias,
    isAdmin,
    status,
    enrollments: toEnrollmentViews(stored, courses, today),
  };
}

async function toInvitationView(
  db: Db,
  invitation: InvitationRecord,
  today: string,
): Promise<MeResponse["invitations"][number]> {
  const { hospitalId, hospitalName, isAdmin, alias, joinDate } = invitation;
  const courses = await findCourses(db, hospitalId);
  return {
    hospitalId,
    hospitalName,
    isAdmin,
    alias,
    courses: invitation.courses.map((item) => {
      const courseId = invitedCourseId(item, joinDate, courses, today);
      const course = courseOf(courses, courseId);
      return {
        itineraryId: item.itineraryId,
        itineraryName: course.itineraryName,
        courseId,
        courseName: course.name,
        role: item.role,
      };
    }),
  };
}

/** Solo datos de quien llama. */
export async function getMe(db: AppDeps["db"], actor: Actor, now: Date): Promise<MeResponse> {
  const account = await findAccount(db, actor.accountId);
  if (!account) throw new DomainError("Unauthenticated");

  const [memberships, invitations] = await Promise.all([
    findMemberships(db, account.id),
    findInvitations(db, account.email),
  ]);
  const current = memberships.find((m) => m.id === actor.membership?.id);
  const open = invitations.filter(
    (invitation) => !memberships.some((m) => m.hospitalId === invitation.hospitalId),
  );

  const platformHospitals = actor.platformRoles.includes("platform_admin")
    ? await listActiveHospitals(db)
    : [];
  // Sin membresía, el hospital que consulta el rol de plataforma.
  const hospital = current
    ? { id: current.hospitalId, name: current.hospitalName, slug: current.hospitalSlug }
    : (platformHospitals.find((h) => h.id === actor.platformView?.hospitalId) ?? null);

  const today = madridToday(now);
  return {
    account: { email: account.email, firstName: account.firstName, lastName: account.lastName },
    membership: current ? await toMembershipView(db, current, today) : null,
    hospital,
    memberships: memberships.map(({ hospitalId, hospitalName, isAdmin, status }) => ({
      hospitalId,
      hospitalName,
      isAdmin,
      status,
    })),
    invitations: await Promise.all(
      open.map((invitation) => toInvitationView(db, invitation, today)),
    ),
    platformRoles: actor.platformRoles,
    platformHospitals,
  };
}

/**
 * Nombre y apellidos son de la cuenta y se guardan siempre; el alias es de la
 * membresía del hospital de la sesión y exige que esté activa.
 */
export async function updateProfile(
  db: AppDeps["db"],
  actor: Actor,
  input: ProfileUpdate,
): Promise<void> {
  const { firstName, lastName, alias } = input;
  const { membership } = actor;
  try {
    await db.transaction(async (tx) => {
      const account = await findAccount(tx, actor.accountId);
      if (!account) throw new DomainError("Unauthenticated");
      if (alias !== undefined) {
        if (!membership) {
          throw new DomainError(actor.needsHospitalChoice ? "NoActiveHospital" : "Forbidden");
        }
        if (membership.status !== "active") throw new DomainError("ProfileNotActive");
      }
      await updateAccountNames(tx, account.id, { firstName, lastName });
      if (alias !== undefined && membership) {
        await updateAlias(tx, membership.hospitalId, membership.id, alias);
      }
    });
  } catch (error) {
    if (isUniqueViolation(error, "membership_hospital_id_alias_uq")) {
      throw new DomainError("AliasTaken");
    }
    throw error;
  }
}
