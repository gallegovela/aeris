// Panel del curso en los tests de integración: personal con sesión y llamadas.
import { account, enrollment, invitation, invitationCourse, membership } from "@aeris/db";
import { and, eq, sql } from "drizzle-orm";
import { type Harness, type Hospital, uniqueEmail } from "./auth.js";

/** Hospital Valme con un administrador y un tutor de R1 y R2 dentro. */
export async function staffed(h: Harness) {
  const hospital: Hospital = await h.hospital("valme");
  const [adminEmail = ""] = hospital.adminEmails;
  const admin = await h.signIn(adminEmail);
  const tutorEmail = uniqueEmail("tutor");
  const tutorMember = await h.addMember(hospital.id, tutorEmail, { tutor: ["R1", "R2"] });
  const tutor = await h.signIn(tutorEmail);
  const course = async (name: string) => (await h.courseNamed(hospital.id, name)).courseId;
  const r = {
    R1: await course("R1"),
    R2: await course("R2"),
    R3: await course("R3"),
    R4: await course("R4"),
    R5: await course("R5"),
  };
  return { hospital, adminEmail, admin, tutor, tutorEmail, tutorMember, courses: r };
}

export const invitations = (h: Harness, cookie: string, courseId: string) =>
  h.call(`/api/courses/${courseId}/invitations`, { cookie });

export const students = (h: Harness, cookie: string, courseId: string) =>
  h.call(`/api/courses/${courseId}/students`, { cookie });

export const invite = (
  h: Harness,
  cookie: string,
  courseId: string,
  body: { email: string; alias: string; role?: "resident" | "tutor"; joinDate?: string },
) =>
  h.call(`/api/courses/${courseId}/invitations`, {
    method: "POST",
    cookie,
    body: { role: "resident", ...body },
  });

export const enroll = (
  h: Harness,
  cookie: string,
  courseId: string,
  body: { email: string; role: "resident" | "tutor"; joinDate?: string },
) => h.call(`/api/courses/${courseId}/enrollments`, { method: "POST", cookie, body });

export const withdraw = (h: Harness, cookie: string, courseId: string, invitationId: string) =>
  h.call(`/api/courses/${courseId}/invitations/${invitationId}`, { method: "DELETE", cookie });

export async function accountOf(h: Harness, email: string) {
  const [row] = await h.db
    .select()
    .from(account)
    .where(sql`lower(${account.email}) = ${email.toLowerCase()}`);
  return row;
}

export async function invitationsOf(h: Harness, email: string) {
  return h.db.select().from(invitation).where(eq(invitation.email, email));
}

/** Filas de la invitación como «R2 resident», ordenadas. */
export async function grantedOf(h: Harness, hospital: Hospital, invitationId: string) {
  const rows = await h.db
    .select()
    .from(invitationCourse)
    .where(eq(invitationCourse.invitationId, invitationId));
  const names = new Map<string, string>();
  for (const name of ["R1", "R2", "R3", "R4", "R5"]) {
    names.set((await h.courseNamed(hospital.id, name)).courseId, name);
  }
  return rows.map((row) => `${names.get(row.courseId)} ${row.role}`).sort();
}

export const enrollmentsOf = (h: Harness, hospitalId: string, membershipId: string) =>
  h.db
    .select()
    .from(enrollment)
    .where(and(eq(enrollment.hospitalId, hospitalId), eq(enrollment.membershipId, membershipId)));

export async function adminMembershipId(h: Harness, email: string): Promise<string> {
  const [row] = await h.db
    .select({ id: membership.id })
    .from(membership)
    .innerJoin(account, eq(account.id, membership.accountId))
    .where(eq(account.email, email));
  return row?.id ?? "";
}
