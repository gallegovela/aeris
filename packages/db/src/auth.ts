// Acceso, sesión y solicitud de perfil. Son consultas sobre la propia cuenta
// (cruzan hospitales por definición) o sobre tablas sin hospital; ninguna toca
// tablas privadas. Un hospital archivado no da acceso (RF-AUT-16).
import type { MembershipStatus, Role } from "@aeris/shared";
import { and, desc, eq, gt, inArray, isNull, lt, lte, or, sql, sum } from "drizzle-orm";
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

type Db = NodePgDatabase | Tx;

export interface MembershipRecord {
  id: string;
  hospitalId: string;
  hospitalName: string;
  hospitalSlug: string;
  alias: string;
  role: Role;
  status: MembershipStatus;
  course: number | null;
  joinDate: string | null;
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

/** RF-AUT-01: invitación activa, membresía `pending`/`active` o rol de plataforma. */
export async function canReceiveLink(db: Db, email: string): Promise<boolean> {
  if ((await findInvitedHospitals(db, email)).length > 0) return true;

  const [member] = await db
    .select({ id: membership.id })
    .from(membership)
    .innerJoin(account, eq(account.id, membership.accountId))
    .innerJoin(hospital, activeHospital(membership.hospitalId))
    .where(and(sameEmail(account.email, email), inArray(membership.status, ["pending", "active"])))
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
): Promise<{ id: string; email: string } | null> {
  if (!UUID.test(accountId)) return null;
  const [row] = await db
    .select({ id: account.id, email: account.email })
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
      role: membership.role,
      status: membership.status,
      course: membership.course,
      joinDate: membership.joinDate,
    })
    .from(membership)
    .innerJoin(hospital, activeHospital(membership.hospitalId))
    .where(eq(membership.accountId, accountId))
    .orderBy(desc(membership.createdAt), desc(membership.id));
  // Los valores los garantizan las restricciones de la tabla.
  return rows as MembershipRecord[];
}

export async function findPlatformRoles(db: Db, accountId: string): Promise<"platform_admin"[]> {
  if (!UUID.test(accountId)) return [];
  const rows = await db
    .select({ role: platformRoleAssignment.role })
    .from(platformRoleAssignment)
    .where(eq(platformRoleAssignment.accountId, accountId));
  return rows.map(() => "platform_admin" as const);
}

export async function findInvitedHospitals(
  db: Db,
  email: string,
): Promise<{ hospitalId: string; hospitalName: string }[]> {
  return db
    .select({ hospitalId: invitation.hospitalId, hospitalName: hospital.name })
    .from(invitation)
    .innerJoin(hospital, activeHospital(invitation.hospitalId))
    .where(and(sameEmail(invitation.email, email), isNull(invitation.revokedAt)))
    .orderBy(hospital.name);
}

export async function createSession(
  db: Db,
  input: {
    idHash: string;
    accountId: string;
    active: { hospitalId: string; membershipId: string } | null;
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

/** Crea la solicitud o reabre la rechazada sobre la misma fila (RF-AUT-12). */
export async function requestMembership(
  tx: Tx,
  input: {
    hospitalId: string;
    accountId: string;
    alias: string;
    role: "resident" | "tutor";
    course: number | null;
    joinDate: string | null;
  },
): Promise<{ outcome: "created" | "reopened"; id: string } | { outcome: "exists" }> {
  const [existing] = await tx
    .select({ id: membership.id, status: membership.status })
    .from(membership)
    .where(
      and(
        eq(membership.hospitalId, input.hospitalId),
        eq(membership.accountId, input.accountId),
      ),
    )
    .for("update");

  if (!existing) {
    const id = uuidv7();
    await tx.insert(membership).values({ ...input, id, status: "pending" });
    return { outcome: "created", id };
  }
  if (existing.status !== "rejected") return { outcome: "exists" };

  await tx
    .update(membership)
    .set({
      alias: input.alias,
      role: input.role,
      course: input.course,
      joinDate: input.joinDate,
      status: "pending",
    })
    .where(and(eq(membership.hospitalId, input.hospitalId), eq(membership.id, existing.id)));
  return { outcome: "reopened", id: existing.id };
}

/**
 * Parte de la baja completa de un hospital (RF-AUT-07): revoca la invitación y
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
        sameEmail(invitation.email, found.email),
        isNull(invitation.revokedAt),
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
