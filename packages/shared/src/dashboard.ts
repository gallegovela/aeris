// Cálculo puro de las cifras de los paneles (RF-DSH-03 a 06 y 10). Todas las
// fechas son días `YYYY-MM-DD` de Europe/Madrid.
import type { AdminDashboard, HospitalFigures, TutorDashboard } from "./dashboard.schema.js";
import { addDays, daysBetween } from "./dates.js";
import type { Enrollment } from "./enrollment.js";
import { effectiveTutorCourses, type MembershipStatus, rolesOf } from "./permissions.js";

export type ActivityMember = {
  id: string;
  status: MembershipStatus;
  isAdmin: boolean;
  createdOn: string;
  lastAccessOn: string | null;
  /** Con el curso ACTUAL. */
  enrollments: readonly Enrollment[];
};

export type ActivityInvitation = {
  createdBy: string | null;
  createdOn: string;
  usedOn: string | null;
  revoked: boolean;
};

export type DashboardCourse = { id: string; name: string; itineraryName: string };

type Activity = {
  courses: readonly DashboardCourse[];
  members: readonly ActivityMember[];
  invitations: readonly ActivityInvitation[];
  today: string;
};

const isActive = (member: ActivityMember) => member.status === "active";
const isPending = (invitation: ActivityInvitation) =>
  invitation.usedOn === null && !invitation.revoked;
const residentIn = (member: ActivityMember, courseId: string) =>
  member.enrollments.some((e) => e.role === "resident" && e.courseId === courseId);

/** Acceso en los últimos `days` días naturales, contando hoy. */
const accessedWithin = (member: ActivityMember, today: string, days: number) =>
  member.lastAccessOn !== null && member.lastAccessOn >= addDays(today, 1 - days);

const courseRef = (course: DashboardCourse) => ({
  courseId: course.id,
  courseName: course.name,
  itineraryName: course.itineraryName,
});

function activeUsers(members: readonly ActivityMember[], today: string, days: number) {
  const seen = members.filter((member) => isActive(member) && accessedWithin(member, today, days));
  // `rolesOf` no mira el hospital.
  const roles = seen.map((member) => rolesOf({ ...member, hospitalId: "" }));
  const count = (role: "admin" | "tutor" | "resident") =>
    roles.filter((mine) => mine.includes(role)).length;
  return {
    total: seen.length,
    admin: count("admin"),
    tutor: count("tutor"),
    resident: count("resident"),
  };
}

/** El panel del administrador sin la cifra de logros, que no sale de la actividad. */
export type HospitalActivity = Omit<AdminDashboard, "achievementsToReview">;

export function summarizeHospital({
  courses,
  members,
  invitations,
  today,
}: Activity): HospitalActivity {
  const active = members.filter(isActive);
  const tutoring = active.map(effectiveTutorCourses);
  const monthAgo = addDays(today, -29);
  const pending = invitations.filter(isPending);

  const rows = courses.map((course) => ({
    ...courseRef(course),
    residents: active.filter((member) => residentIn(member, course.id)).length,
    tutors: tutoring.filter((ids) => ids.includes(course.id)).length,
  }));

  return {
    activeUsers: {
      last7Days: activeUsers(members, today, 7),
      last30Days: activeUsers(members, today, 30),
    },
    newMembers30Days: members.filter((member) => member.createdOn >= monthAgo).length,
    invitations: {
      pending: pending.length,
      pendingOver7Days: pending.filter((i) => daysBetween(i.createdOn, today) > 7).length,
      accepted30Days: invitations.filter((i) => i.usedOn !== null && i.usedOn >= monthAgo).length,
    },
    suspended: members.filter((member) => member.status === "suspended").length,
    people: {
      residents: active.filter((member) => member.enrollments.some((e) => e.role === "resident"))
        .length,
      tutors: tutoring.filter((ids) => ids.length > 0).length,
      coursesWithoutTutor: rows.filter((row) => row.tutors === 0).length,
    },
    courses: rows,
  };
}

export function summarizeTutor({
  courses,
  members,
  invitations,
  today,
  membershipId,
  courseIds,
}: Activity & { membershipId: string; courseIds: readonly string[] }): Omit<
  TutorDashboard,
  "achievementsToReview"
> {
  const active = members.filter(isActive);
  return {
    courses: courses
      .filter((course) => courseIds.includes(course.id))
      .map((course) => ({
        ...courseRef(course),
        residents: active.filter((member) => residentIn(member, course.id)).length,
      })),
    activeResidents7Days: active.filter(
      (member) =>
        accessedWithin(member, today, 7) && courseIds.some((id) => residentIn(member, id)),
    ).length,
    pendingInvitations: invitations.filter((i) => isPending(i) && i.createdBy === membershipId)
      .length,
  };
}

/** Las cifras sin el detalle por curso. */
export function toFigures(dashboard: HospitalActivity): HospitalFigures {
  const { activeUsers, newMembers30Days, invitations, suspended, people } = dashboard;
  return { activeUsers, newMembers30Days, invitations, suspended, people };
}

export function sumFigures(rows: readonly HospitalFigures[]): HospitalFigures {
  const sum = (pick: (row: HospitalFigures) => number) =>
    rows.reduce((total, row) => total + pick(row), 0);
  const byRole = (window: "last7Days" | "last30Days") => ({
    total: sum((row) => row.activeUsers[window].total),
    admin: sum((row) => row.activeUsers[window].admin),
    tutor: sum((row) => row.activeUsers[window].tutor),
    resident: sum((row) => row.activeUsers[window].resident),
  });
  return {
    activeUsers: { last7Days: byRole("last7Days"), last30Days: byRole("last30Days") },
    newMembers30Days: sum((row) => row.newMembers30Days),
    invitations: {
      pending: sum((row) => row.invitations.pending),
      pendingOver7Days: sum((row) => row.invitations.pendingOver7Days),
      accepted30Days: sum((row) => row.invitations.accepted30Days),
    },
    suspended: sum((row) => row.suspended),
    people: {
      residents: sum((row) => row.people.residents),
      tutors: sum((row) => row.people.tutors),
      coursesWithoutTutor: sum((row) => row.people.coursesWithoutTutor),
    },
  };
}
