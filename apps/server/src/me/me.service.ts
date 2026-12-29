import {
  type CourseRecord,
  type EnrollmentRecord,
  findAccount,
  findCourses,
  findEnrollments,
  findInvitations,
  findMemberships,
  type InvitationRecord,
  type MembershipRecord,
} from "@aeris/db";
import {
  type Actor,
  DomainError,
  type EnrollmentView,
  madridToday,
  type MeResponse,
  type MembershipView,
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
): Promise<MeResponse["invitations"][number]> {
  const { hospitalId, hospitalName, isAdmin } = invitation;
  const courses = await findCourses(db, hospitalId);
  return {
    hospitalId,
    hospitalName,
    isAdmin,
    courses: invitation.courses.map(({ itineraryId, courseId, role }) => {
      const course = courseOf(courses, courseId);
      return {
        itineraryId,
        itineraryName: course.itineraryName,
        courseId,
        courseName: course.name,
        role,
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

  return {
    account: { email: account.email },
    membership: current ? await toMembershipView(db, current, madridToday(now)) : null,
    hospital: current
      ? { id: current.hospitalId, name: current.hospitalName, slug: current.hospitalSlug }
      : null,
    memberships: memberships.map(({ hospitalId, hospitalName, isAdmin, status }) => ({
      hospitalId,
      hospitalName,
      isAdmin,
      status,
    })),
    invitations: await Promise.all(open.map((invitation) => toInvitationView(db, invitation))),
    platformRoles: actor.platformRoles,
  };
}
