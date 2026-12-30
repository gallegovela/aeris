// Invitaciones y alumnos del panel del curso. Todo filtrado por `hospital_id`,
// salvo lo que es de la cuenta (sin hospital).
import type { InvitedCourse, MembershipStatus } from "@aeris/shared";
import { and, desc, eq, isNull, ne, sql } from "drizzle-orm";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import { invitationColumns, type InvitationRecord, withCourses } from "./auth.js";
import type { Tx } from "./hospitals.js";
import {
  account,
  auditEvent,
  hospital,
  invitation,
  membership,
  platformRoleAssignment,
  session,
} from "./schema/core.js";
import { course, enrollment, invitationCourse } from "./schema/courses.js";

type Db = NodePgDatabase | Tx;

const pending = and(isNull(invitation.revokedAt), isNull(invitation.usedAt));
const byId = (hospitalId: string, id: string) =>
  and(eq(invitation.hospitalId, hospitalId), eq(invitation.id, id));
const ofActiveHospital = and(eq(hospital.id, invitation.hospitalId), eq(hospital.status, "active"));

/** La misma clave que `redeemToken`: serializa lo que toca la cuenta de un correo. */
export async function lockAccountEmail(tx: Tx, email: string): Promise<void> {
  const key = `aeris:account:${email.toLowerCase()}`;
  await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${key}, 0))`);
}

/** Pendiente, o `null`. */
export async function findInvitation(
  db: Db,
  hospitalId: string,
  id: string,
): Promise<InvitationRecord | null> {
  const [row] = await db
    .select(invitationColumns)
    .from(invitation)
    .innerJoin(hospital, ofActiveHospital)
    .where(and(byId(hospitalId, id), pending));
  return row ? withCourses(db, row) : null;
}

/** Pendiente y bloqueada hasta el final de la transacción. */
export async function lockInvitationById(
  tx: Tx,
  hospitalId: string,
  id: string,
): Promise<InvitationRecord | null> {
  const [row] = await tx
    .select(invitationColumns)
    .from(invitation)
    .innerJoin(hospital, ofActiveHospital)
    .where(and(byId(hospitalId, id), pending))
    .for("update", { of: invitation });
  return row ? withCourses(tx, row) : null;
}

/** Por un miembro (con cualquier estado) o por otra invitación pendiente. */
export async function isAliasTaken(
  db: Db,
  hospitalId: string,
  alias: string,
  exceptInvitationId?: string,
): Promise<boolean> {
  const [member] = await db
    .select({ id: membership.id })
    .from(membership)
    .where(
      and(
        eq(membership.hospitalId, hospitalId),
        sql`lower(${membership.alias}) = lower(${alias})`,
      ),
    )
    .limit(1);
  if (member) return true;

  const [invited] = await db
    .select({ id: invitation.id })
    .from(invitation)
    .where(
      and(
        eq(invitation.hospitalId, hospitalId),
        sql`lower(${invitation.alias}) = lower(${alias})`,
        pending,
        exceptInvitationId ? ne(invitation.id, exceptInvitationId) : undefined,
      ),
    )
    .limit(1);
  return invited !== undefined;
}

export async function findMemberByEmail(
  db: Db,
  hospitalId: string,
  email: string,
): Promise<{ id: string; isAdmin: boolean; status: MembershipStatus } | null> {
  const [row] = await db
    .select({ id: membership.id, isAdmin: membership.isAdmin, status: membership.status })
    .from(membership)
    .innerJoin(account, eq(account.id, membership.accountId))
    .where(
      and(
        eq(membership.hospitalId, hospitalId),
        sql`lower(${account.email}) = ${email.toLowerCase()}`,
      ),
    );
  // Los valores de `status` los garantiza la restricción de la tabla.
  return (row as { id: string; isAdmin: boolean; status: MembershipStatus } | undefined) ?? null;
}

export async function insertInvitation(
  tx: Tx,
  input: {
    id: string;
    hospitalId: string;
    email: string;
    alias: string;
    joinDate: string | null;
    createdBy: string;
  },
): Promise<void> {
  await tx.insert(invitation).values(input);
}

export async function updateInvitation(
  tx: Tx,
  hospitalId: string,
  id: string,
  set: { alias?: string; joinDate?: string | null; revokedAt?: Date },
): Promise<void> {
  await tx.update(invitation).set(set).where(byId(hospitalId, id));
}

/** Borra las filas de la invitación e inserta las dadas. */
export async function replaceInvitationCourses(
  tx: Tx,
  hospitalId: string,
  invitationId: string,
  courses: readonly InvitedCourse[],
): Promise<void> {
  await tx
    .delete(invitationCourse)
    .where(
      and(
        eq(invitationCourse.hospitalId, hospitalId),
        eq(invitationCourse.invitationId, invitationId),
      ),
    );
  if (courses.length === 0) return;
  await tx
    .insert(invitationCourse)
    .values(courses.map((item) => ({ ...item, hospitalId, invitationId })));
}

/** No retiradas, de la más reciente a la más antigua. */
export async function listInvitations(
  db: Db,
  hospitalId: string,
  filter: { createdBy?: string },
): Promise<(InvitationRecord & { usedAt: Date | null })[]> {
  const rows = await db
    .select({ ...invitationColumns, usedAt: invitation.usedAt })
    .from(invitation)
    .innerJoin(hospital, ofActiveHospital)
    .where(
      and(
        eq(invitation.hospitalId, hospitalId),
        isNull(invitation.revokedAt),
        filter.createdBy === undefined ? undefined : eq(invitation.createdBy, filter.createdBy),
      ),
    )
    .orderBy(desc(invitation.createdAt), desc(invitation.id));
  const found: (InvitationRecord & { usedAt: Date | null })[] = [];
  // En serie: dentro de una transacción hay una sola conexión.
  for (const row of rows) found.push(await withCourses(db, row));
  return found;
}

/** Inscripciones de residente del itinerario, con su curso guardado. */
export async function listResidents(
  db: Db,
  hospitalId: string,
  itineraryId: string,
): Promise<
  {
    membershipId: string;
    alias: string;
    status: MembershipStatus;
    courseId: string;
    joinDate: string | null;
    firstName: string | null;
    lastName: string | null;
    email: string;
  }[]
> {
  const rows = await db
    .select({
      membershipId: membership.id,
      alias: membership.alias,
      status: membership.status,
      courseId: enrollment.courseId,
      joinDate: enrollment.joinDate,
      firstName: account.firstName,
      lastName: account.lastName,
      email: account.email,
    })
    .from(enrollment)
    .innerJoin(
      course,
      and(eq(course.hospitalId, enrollment.hospitalId), eq(course.id, enrollment.courseId)),
    )
    .innerJoin(
      membership,
      and(
        eq(membership.hospitalId, enrollment.hospitalId),
        eq(membership.id, enrollment.membershipId),
      ),
    )
    .innerJoin(account, eq(account.id, membership.accountId))
    .where(
      and(
        eq(enrollment.hospitalId, hospitalId),
        eq(enrollment.itineraryId, itineraryId),
        eq(enrollment.role, "resident"),
      ),
    );
  return rows.map((row) => ({ ...row, status: row.status as MembershipStatus }));
}

/**
 * Borra la cuenta del correo solo si nunca se verificó y no tiene nada más en
 * ningún hospital. Devuelve si la ha borrado.
 */
export async function deleteUnusedAccount(tx: Tx, email: string): Promise<boolean> {
  const normalized = email.toLowerCase();
  const removed = await tx
    .delete(account)
    .where(
      and(
        sql`lower(${account.email}) = ${normalized}`,
        isNull(account.emailVerifiedAt),
        sql`not exists (select 1 from ${membership} where ${membership.accountId} = ${account.id})`,
        sql`not exists (select 1 from ${platformRoleAssignment} where ${platformRoleAssignment.accountId} = ${account.id})`,
        sql`not exists (select 1 from ${session} where ${session.accountId} = ${account.id})`,
        sql`not exists (select 1 from ${auditEvent} where ${auditEvent.actorAccountId} = ${account.id})`,
        sql`not exists (select 1 from ${invitation} where lower(${invitation.email}) = ${normalized} and ${pending})`,
      ),
    )
    .returning({ id: account.id });
  return removed.length > 0;
}
