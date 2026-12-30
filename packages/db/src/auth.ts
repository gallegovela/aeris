// Acceso, sesión e invitaciones. Son consultas sobre la propia cuenta
// (cruzan hospitales por definición) o sobre tablas sin hospital; ninguna toca
// tablas privadas. Un hospital archivado no da acceso (RF-AUT-16).
import type { EnrollmentRole, InvitedCourse, MembershipStatus } from "@aeris/shared";
import { and, asc, desc, eq, gt, isNull, lt, lte, or, sql, sum } from "drizzle-orm";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import type { Tx } from "./hospitals.js";
import { uuidv7 } from "./id.js";
import {
  account,
  hospital,
  invitation,
  magicLink,
  membership,
  platformRoleAssignment,
  rateLimit,
  session,
} from "./schema/core.js";
import { course, enrollment, invitationCourse, itinerary } from "./schema/courses.js";

type Db = NodePgDatabase | Tx;

export interface MembershipRecord {
  id: string;
  hospitalId: string;
  hospitalName: string;
  hospitalSlug: string;
  alias: string;
  isAdmin: boolean;
  status: MembershipStatus;
}

export interface InvitationRecord {
  id: string;
  hospitalId: string;
  hospitalName: string;
  isAdmin: boolean;
  email: string;
  alias: string | null;
  joinDate: string | null;
  createdBy: string | null;
  /** Orden: itinerario y posición. */
  courses: InvitedCourse[];
}

export interface SessionRecord {
  accountId: string;
  activeHospitalId: string | null;
  activeMembershipId: string | null;
  createdAt: Date;
  expiresAt: Date;
  lastSeenAt: Date;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const sameEmail = (column: typeof account.email | typeof invitation.email, email: string) =>
  sql`lower(${column}) = ${email.toLowerCase()}`;

const activeHospital = (hospitalId: typeof membership.hospitalId | typeof invitation.hospitalId) =>
  and(eq(hospital.id, hospitalId), eq(hospital.status, "active"));

/** RF-AUT-01: invitación activa, membresía `active` o rol de plataforma. */
export async function canReceiveLink(db: Db, email: string): Promise<boolean> {
  if ((await findInvitations(db, email)).length > 0) return true;

  const [member] = await db
    .select({ id: membership.id })
    .from(membership)
    .innerJoin(account, eq(account.id, membership.accountId))
    .innerJoin(hospital, activeHospital(membership.hospitalId))
    .where(and(sameEmail(account.email, email), eq(membership.status, "active")))
    .limit(1);
  if (member) return true;

  const [platform] = await db
    .select({ accountId: platformRoleAssignment.accountId })
    .from(platformRoleAssignment)
    .innerJoin(account, eq(account.id, platformRoleAssignment.accountId))
    .where(sameEmail(account.email, email))
    .limit(1);
  return platform !== undefined;
}

export async function insertMagicLink(
  db: Db,
  input: { tokenHash: string; email: string; expiresAt: Date; now: Date },
): Promise<void> {
  // Minimización de datos: los enlaces caducados guardan correos.
  await db.delete(magicLink).where(lte(magicLink.expiresAt, input.now));
  await db.insert(magicLink).values({
    tokenHash: input.tokenHash,
    email: input.email,
    expiresAt: input.expiresAt,
    createdAt: input.now,
  });
}

/** Gasta el enlace y devuelve su correo, o `null` si no sirve. */
export async function consumeMagicLink(
  db: Db,
  tokenHash: string,
  now: Date,
): Promise<string | null> {
  const [row] = await db
    .update(magicLink)
    .set({ usedAt: now })
    .where(
      and(
        eq(magicLink.tokenHash, tokenHash),
        isNull(magicLink.usedAt),
        gt(magicLink.expiresAt, now),
      ),
    )
    .returning({ email: magicLink.email });
  return row?.email ?? null;
}

export async function markEmailVerified(db: Db, accountId: string, now: Date): Promise<void> {
  await db
    .update(account)
    .set({ emailVerifiedAt: now })
    .where(and(eq(account.id, accountId), isNull(account.emailVerifiedAt)));
}

export async function findAccount(
  db: Db,
  accountId: string,
): Promise<{
  id: string;
  email: string;
  firstName: string | null;
  lastName: string | null;
} | null> {
  if (!UUID.test(accountId)) return null;
  const [row] = await db
    .select({
      id: account.id,
      email: account.email,
      firstName: account.firstName,
      lastName: account.lastName,
    })
    .from(account)
    .where(eq(account.id, accountId));
  return row ?? null;
}

/** De la más reciente a la más antigua. */
export async function findMemberships(db: Db, accountId: string): Promise<MembershipRecord[]> {
  if (!UUID.test(accountId)) return [];
  const rows = await db
    .select({
      id: membership.id,
      hospitalId: membership.hospitalId,
      hospitalName: hospital.name,
      hospitalSlug: hospital.slug,
      alias: membership.alias,
      isAdmin: membership.isAdmin,
      status: membership.status,
    })
    .from(membership)
    .innerJoin(hospital, activeHospital(membership.hospitalId))
    .where(eq(membership.accountId, accountId))
    .orderBy(desc(membership.createdAt), desc(membership.id));
  // Los valores los garantizan las restricciones de la tabla.
  return rows as MembershipRecord[];
}

export interface HospitalRef {
  id: string;
  name: string;
  slug: string;
}

const hospitalRef = { id: hospital.id, name: hospital.name, slug: hospital.slug };

/** Los que puede consultar el rol de plataforma. */
export async function listActiveHospitals(db: Db): Promise<HospitalRef[]> {
  return db
    .select(hospitalRef)
    .from(hospital)
    .where(eq(hospital.status, "active"))
    .orderBy(asc(hospital.name), asc(hospital.id));
}

/** `null` si no existe o está archivado. */
export async function findActiveHospital(db: Db, hospitalId: string): Promise<HospitalRef | null> {
  if (!UUID.test(hospitalId)) return null;
  const [row] = await db
    .select(hospitalRef)
    .from(hospital)
    .where(and(eq(hospital.id, hospitalId), eq(hospital.status, "active")));
  return row ?? null;
}

export async function findPlatformRoles(db: Db, accountId: string): Promise<"platform_admin"[]> {
  if (!UUID.test(accountId)) return [];
  const rows = await db
    .select({ role: platformRoleAssignment.role })
    .from(platformRoleAssignment)
    .where(eq(platformRoleAssignment.accountId, accountId));
  return rows.map(() => "platform_admin" as const);
}

/** Sin retirar ni usar. */
const liveInvitation = (email: string) =>
  and(
    sameEmail(invitation.email, email),
    isNull(invitation.revokedAt),
    isNull(invitation.usedAt),
  );

export const invitationColumns = {
  id: invitation.id,
  hospitalId: invitation.hospitalId,
  hospitalName: hospital.name,
  isAdmin: invitation.isAdmin,
  email: invitation.email,
  alias: invitation.alias,
  joinDate: invitation.joinDate,
  createdBy: invitation.createdBy,
};

export async function withCourses<T extends Omit<InvitationRecord, "courses">>(
  db: Db,
  row: T,
): Promise<T & Pick<InvitationRecord, "courses">> {
  const courses = await db
    .select({
      itineraryId: invitationCourse.itineraryId,
      courseId: invitationCourse.courseId,
      role: invitationCourse.role,
      grantedOn: invitationCourse.grantedOn,
    })
    .from(invitationCourse)
    .innerJoin(
      course,
      and(
        eq(course.hospitalId, invitationCourse.hospitalId),
        eq(course.id, invitationCourse.courseId),
      ),
    )
    .innerJoin(
      itinerary,
      and(eq(itinerary.hospitalId, course.hospitalId), eq(itinerary.id, course.itineraryId)),
    )
    .where(
      and(
        eq(invitationCourse.hospitalId, row.hospitalId),
        eq(invitationCourse.invitationId, row.id),
      ),
    )
    .orderBy(
      asc(itinerary.createdAt),
      asc(itinerary.id),
      asc(course.position),
      asc(invitationCourse.role),
    );
  // Los valores de `role` los garantiza la restricción de la tabla.
  return { ...row, courses: courses as InvitationRecord["courses"] };
}

/** Invitaciones vigentes del correo, en hospitales activos. */
export async function findInvitations(db: Db, email: string): Promise<InvitationRecord[]> {
  const rows = await db
    .select(invitationColumns)
    .from(invitation)
    .innerJoin(hospital, activeHospital(invitation.hospitalId))
    .where(liveInvitation(email))
    .orderBy(hospital.name);
  const found: InvitationRecord[] = [];
  // En serie: dentro de una transacción hay una sola conexión.
  for (const row of rows) found.push(await withCourses(db, row));
  return found;
}

/** La vigente en ese hospital, bloqueada hasta el final de la transacción. */
export async function lockInvitation(
  tx: Tx,
  hospitalId: string,
  email: string,
): Promise<InvitationRecord | null> {
  const [row] = await tx
    .select(invitationColumns)
    .from(invitation)
    .innerJoin(hospital, activeHospital(invitation.hospitalId))
    .where(and(eq(invitation.hospitalId, hospitalId), liveInvitation(email)))
    .for("update", { of: invitation });
  return row ? withCourses(tx, row) : null;
}

export async function markInvitationUsed(
  tx: Tx,
  hospitalId: string,
  invitationId: string,
  now: Date,
): Promise<void> {
  await tx
    .update(invitation)
    .set({ usedAt: now })
    .where(and(eq(invitation.hospitalId, hospitalId), eq(invitation.id, invitationId)));
}

/** Con cualquier estado. */
export async function findMembership(
  db: Db,
  hospitalId: string,
  accountId: string,
): Promise<{ id: string } | null> {
  const [row] = await db
    .select({ id: membership.id })
    .from(membership)
    .where(and(eq(membership.hospitalId, hospitalId), eq(membership.accountId, accountId)));
  return row ?? null;
}

/** Membresía activa con sus inscripciones; lo concedido lo decide quien llama. */
export async function createMember(
  tx: Tx,
  input: {
    hospitalId: string;
    accountId: string;
    alias: string;
    isAdmin: boolean;
    enrollments: {
      itineraryId: string;
      /** El curso a guardar. */
      courseId: string;
      role: EnrollmentRole;
      joinDate: string | null;
    }[];
  },
): Promise<{ id: string }> {
  const { enrollments, ...member } = input;
  const id = uuidv7();
  await tx.insert(membership).values({ ...member, id, status: "active" });
  if (enrollments.length > 0) {
    await tx.insert(enrollment).values(
      enrollments.map((e) => ({
        ...e,
        id: uuidv7(),
        hospitalId: input.hospitalId,
        membershipId: id,
      })),
    );
  }
  return { id };
}

export async function createSession(
  db: Db,
  input: {
    idHash: string;
    accountId: string;
    /** `membershipId: null`: consulta de plataforma sin ser miembro. */
    active: { hospitalId: string; membershipId: string | null } | null;
    createdAt: Date;
    expiresAt: Date;
    lastSeenAt: Date;
  },
): Promise<void> {
  const { active, ...values } = input;
  await db.insert(session).values({
    ...values,
    activeHospitalId: active?.hospitalId ?? null,
    activeMembershipId: active?.membershipId ?? null,
  });
}

export async function findSession(
  db: Db,
  idHash: string,
  now: Date,
): Promise<SessionRecord | null> {
  const [row] = await db
    .select({
      accountId: session.accountId,
      activeHospitalId: session.activeHospitalId,
      activeMembershipId: session.activeMembershipId,
      createdAt: session.createdAt,
      expiresAt: session.expiresAt,
      lastSeenAt: session.lastSeenAt,
    })
    .from(session)
    .where(and(eq(session.idHash, idHash), gt(session.expiresAt, now)));
  return row ?? null;
}

export async function updateSession(
  db: Db,
  idHash: string,
  set: Partial<{
    activeHospitalId: string;
    activeMembershipId: string;
    lastSeenAt: Date;
    expiresAt: Date;
  }>,
): Promise<void> {
  await db.update(session).set(set).where(eq(session.idHash, idHash));
}

export async function deleteSession(db: Db, idHash: string): Promise<void> {
  await db.delete(session).where(eq(session.idHash, idHash));
}

/**
 * Parte de la baja completa de un hospital (RF-AUT-07): revoca la invitación sin usar y
 * cierra las sesiones en él y las que no tienen hospital. La membresía la
 * suspende quien llama, en la misma transacción.
 */
export async function revokeHospitalAccess(
  tx: Tx,
  input: { hospitalId: string; accountId: string; now: Date },
): Promise<void> {
  const found = await findAccount(tx, input.accountId);
  if (!found) return;

  await tx
    .update(invitation)
    .set({ revokedAt: input.now })
    .where(
      and(
        eq(invitation.hospitalId, input.hospitalId),
        liveInvitation(found.email),
      ),
    );
  await tx
    .delete(session)
    .where(
      and(
        eq(session.accountId, input.accountId),
        or(eq(session.activeHospitalId, input.hospitalId), isNull(session.activeHospitalId)),
      ),
    );
}

/** Cuenta la petición en cubos de un minuto y devuelve el total de la ventana. */
export async function countRateHit(
  db: Db,
  key: string,
  now: Date,
  windowMs: number,
): Promise<number> {
  const windowStart = new Date(Math.floor(now.getTime() / 60_000) * 60_000);
  await db
    .delete(rateLimit)
    .where(
      and(eq(rateLimit.key, key), lt(rateLimit.windowStart, new Date(now.getTime() - windowMs))),
    );
  await db
    .insert(rateLimit)
    .values({ key, windowStart, count: 1 })
    .onConflictDoUpdate({
      target: [rateLimit.key, rateLimit.windowStart],
      set: { count: sql`${rateLimit.count} + 1` },
    });
  const [row] = await db
    .select({ total: sum(rateLimit.count) })
    .from(rateLimit)
    .where(eq(rateLimit.key, key));
  return Number(row?.total ?? 0);
}

function isViolation(error: unknown, constraint: string): boolean {
  if (typeof error !== "object" || error === null) return false;
  const found = error as { code?: unknown; constraint?: unknown };
  return found.code === "23505" && found.constraint === constraint;
}

/** Violación de unicidad, directa o envuelta por Drizzle en `cause`. */
export function isUniqueViolation(error: unknown, constraint: string): boolean {
  return (
    isViolation(error, constraint) ||
    (error instanceof Error && isViolation(error.cause, constraint))
  );
}
