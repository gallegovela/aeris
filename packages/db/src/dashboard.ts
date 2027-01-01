// Cifras de los paneles. Todo filtrado por `hospital_id`; de aquí solo salen
// agregados, nunca la fecha de acceso de nadie (RF-DSH-02 y 09).
import {
  type ActivityInvitation,
  type ActivityMember,
  type DashboardCourse,
  type HospitalActivity,
  madridToday,
  type MembershipStatus,
  type PlatformDashboard,
  resolveEnrollments,
  type StoredEnrollment,
  summarizeHospital,
  summarizeTutor,
  toFigures,
  type TutorDashboard,
} from "@aeris/shared";
import { and, eq, isNull, lt, or } from "drizzle-orm";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import { listActiveHospitals } from "./auth.js";
import { findCourses } from "./courses.js";
import type { Tx } from "./hospitals.js";
import { invitation, membership } from "./schema/core.js";
import { enrollment } from "./schema/courses.js";

type Db = NodePgDatabase | Tx;

/** Como mucho una escritura por membresía y día. No lee la fecha. */
export async function touchLastAccess(
  db: Db,
  hospitalId: string,
  membershipId: string,
  today: string,
): Promise<void> {
  await db
    .update(membership)
    .set({ lastAccessOn: today })
    .where(
      and(
        eq(membership.hospitalId, hospitalId),
        eq(membership.id, membershipId),
        eq(membership.status, "active"),
        or(isNull(membership.lastAccessOn), lt(membership.lastAccessOn, today)),
      ),
    );
}

async function loadActivity(
  db: Db,
  hospitalId: string,
  today: string,
): Promise<{
  courses: DashboardCourse[];
  members: ActivityMember[];
  invitations: ActivityInvitation[];
  today: string;
}> {
  // En serie: dentro de una transacción hay una sola conexión.
  const courses = await findCourses(db, hospitalId);
  const memberships = await db
    .select({
      id: membership.id,
      status: membership.status,
      isAdmin: membership.isAdmin,
      createdAt: membership.createdAt,
      lastAccessOn: membership.lastAccessOn,
    })
    .from(membership)
    .where(eq(membership.hospitalId, hospitalId));
  const enrollments = await db
    .select({
      membershipId: enrollment.membershipId,
      courseId: enrollment.courseId,
      role: enrollment.role,
      joinDate: enrollment.joinDate,
    })
    .from(enrollment)
    .where(eq(enrollment.hospitalId, hospitalId));
  const invitations = await db
    .select({
      createdBy: invitation.createdBy,
      createdAt: invitation.createdAt,
      usedAt: invitation.usedAt,
      revokedAt: invitation.revokedAt,
    })
    .from(invitation)
    .where(eq(invitation.hospitalId, hospitalId));

  const stored = new Map<string, StoredEnrollment[]>();
  for (const { membershipId, role, ...item } of enrollments) {
    const list = stored.get(membershipId) ?? [];
    // Los valores de `role` los garantiza la restricción de la tabla.
    list.push({ ...item, role: role as StoredEnrollment["role"] });
    stored.set(membershipId, list);
  }

  return {
    courses: courses.map(({ id, name, itineraryName }) => ({ id, name, itineraryName })),
    members: memberships.map(({ createdAt, status, ...member }) => ({
      ...member,
      status: status as MembershipStatus,
      createdOn: madridToday(createdAt),
      enrollments: resolveEnrollments(stored.get(member.id) ?? [], courses, today),
    })),
    invitations: invitations.map(({ createdBy, createdAt, usedAt, revokedAt }) => ({
      createdBy,
      createdOn: madridToday(createdAt),
      usedOn: usedAt === null ? null : madridToday(usedAt),
      revoked: revokedAt !== null,
    })),
    today,
  };
}

export async function hospitalDashboard(
  db: Db,
  hospitalId: string,
  today: string,
): Promise<HospitalActivity> {
  return summarizeHospital(await loadActivity(db, hospitalId, today));
}

export async function tutorDashboard(
  db: Db,
  hospitalId: string,
  tutor: { membershipId: string; courseIds: readonly string[] },
  today: string,
): Promise<Omit<TutorDashboard, "achievementsToReview">> {
  return summarizeTutor({ ...(await loadActivity(db, hospitalId, today)), ...tutor });
}

/** EXCEPCIÓN al filtro por hospital: recorre los activos y devuelve solo agregados. */
export async function listHospitalFigures(
  db: Db,
  today: string,
): Promise<PlatformDashboard["hospitals"]> {
  const rows: PlatformDashboard["hospitals"] = [];
  for (const { id, name } of await listActiveHospitals(db)) {
    rows.push({
      hospitalId: id,
      hospitalName: name,
      figures: toFigures(await hospitalDashboard(db, id, today)),
    });
  }
  return rows;
}
