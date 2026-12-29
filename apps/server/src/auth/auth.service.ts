// Acceso por enlace, cambio de hospital y solicitud de perfil.
import {
  canReceiveLink,
  consumeMagicLink,
  createSession,
  deleteSession,
  ensureAccount,
  findAccount,
  findInvitedHospitals,
  findMemberships,
  findSession,
  insertMagicLink,
  isUniqueViolation,
  markEmailVerified,
  requestMembership,
} from "@aeris/db";
import {
  type Actor,
  courseAtJoin,
  DomainError,
  madridToday,
  type MembershipRequest,
  type MembershipView,
} from "@aeris/shared";
import { sql } from "drizzle-orm";
import type { AppDeps } from "../app.js";
import { logger } from "../logger.js";
import { toMembershipView } from "../me/me.service.js";
import { sessionExpiry } from "./session.js";
import { hashToken, newToken } from "./tokens.js";

const LINK_MS = 15 * 60_000;

export type AuthDeps = Pick<AppDeps, "db" | "mailer" | "appUrl"> & { now: () => Date };

/** Todo lo que depende de si hay acceso: se lanza sin esperarlo (RF-AUT-02). */
export async function issueMagicLink(deps: AuthDeps, email: string): Promise<void> {
  const address = email.toLowerCase();
  try {
    if (!(await canReceiveLink(deps.db, address))) return;
    const { token, hash } = newToken();
    const now = deps.now();
    await insertMagicLink(deps.db, {
      tokenHash: hash,
      email: address,
      expiresAt: new Date(now.getTime() + LINK_MS),
      now,
    });
    // En el fragmento: no llega a los registros.
    const url = `${new URL(deps.appUrl).origin}/acceso/entrar#token=${token}`;
    await deps.mailer.sendMagicLink(address, url);
  } catch (error) {
    logger.error(
      {
        error: error instanceof Error ? error.name : "unknown",
        email: hashToken(address).slice(0, 8),
      },
      "no se ha podido enviar el enlace",
    );
  }
}

/** Canjea el enlace por una sesión y devuelve su token. */
export async function redeemToken(
  deps: AuthDeps,
  token: string,
  previousSession: string | undefined,
): Promise<string> {
  const now = deps.now();
  const created = newToken();

  await deps.db.transaction(async (tx) => {
    const email = await consumeMagicLink(tx, hashToken(token), now);
    // Puede haber habido una baja desde que se pidió; al fallar, se revierte.
    if (email === null || !(await canReceiveLink(tx, email))) {
      throw new DomainError("InvalidToken");
    }
    const key = `aeris:account:${email.toLowerCase()}`;
    await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${key}, 0))`);
    const accountId = await ensureAccount(tx, email);
    await markEmailVerified(tx, accountId, now);
    if (previousSession) await deleteSession(tx, hashToken(previousSession));

    const active = (await findMemberships(tx, accountId)).filter((m) => m.status === "active");
    const [only] = active;
    await createSession(tx, {
      idHash: created.hash,
      accountId,
      active:
        active.length === 1 && only
          ? { hospitalId: only.hospitalId, membershipId: only.id }
          : null,
      createdAt: now,
      expiresAt: sessionExpiry(now, now),
      lastSeenAt: now,
    });
  });

  return created.token;
}

export async function logout(deps: AuthDeps, sessionToken: string | undefined): Promise<void> {
  if (sessionToken) await deleteSession(deps.db, hashToken(sessionToken));
}

/** Emite una sesión nueva en otro hospital y borra la anterior (RF-AUT-09). */
export async function switchHospital(
  deps: AuthDeps,
  actor: Actor,
  sessionToken: string | undefined,
  hospitalId: string,
): Promise<string> {
  const target = (await findMemberships(deps.db, actor.accountId)).find(
    (m) => m.hospitalId === hospitalId && m.status === "active",
  );
  if (!target) throw new DomainError("NotAMember");
  if (!sessionToken) throw new DomainError("Unauthenticated");

  const now = deps.now();
  const previousHash = hashToken(sessionToken);
  const created = newToken();
  await deps.db.transaction(async (tx) => {
    const previous = await findSession(tx, previousHash, now);
    if (!previous || previous.accountId !== actor.accountId) {
      throw new DomainError("Unauthenticated");
    }
    await createSession(tx, {
      idHash: created.hash,
      accountId: actor.accountId,
      active: { hospitalId: target.hospitalId, membershipId: target.id },
      // Se conserva: cambiar de hospital no alarga el tope de 30 días.
      createdAt: previous.createdAt,
      expiresAt: sessionExpiry(previous.createdAt, now),
      lastSeenAt: now,
    });
    await deleteSession(tx, previousHash);
  });

  return created.token;
}

export async function requestProfile(
  deps: AuthDeps,
  actor: Actor,
  input: MembershipRequest,
): Promise<MembershipView> {
  const account = await findAccount(deps.db, actor.accountId);
  if (!account) throw new DomainError("Unauthenticated");

  // Único caso en que se acepta un hospital del cliente: se valida con la invitación.
  const invited = await findInvitedHospitals(deps.db, account.email);
  if (!invited.some((i) => i.hospitalId === input.hospitalId)) {
    throw new DomainError("NotInvited");
  }

  const today = madridToday(deps.now());
  const resident = input.role === "resident" && input.course !== undefined;
  const joinDate = resident ? (input.joinDate ?? null) : null;
  let course: number | null = null;
  if (resident) {
    course = courseAtJoin(input.course as number, joinDate, today);
    if (course === null) throw new DomainError("CourseMismatch");
  }

  const data = {
    hospitalId: input.hospitalId,
    alias: input.alias,
    role: input.role,
    course,
    joinDate,
  };
  try {
    const result = await deps.db.transaction((tx) =>
      requestMembership(tx, { ...data, accountId: account.id }),
    );
    if (result.outcome === "exists") throw new DomainError("AlreadyMember");
    return toMembershipView({ ...data, id: result.id, status: "pending" }, today);
  } catch (error) {
    if (isUniqueViolation(error, "membership_hospital_id_alias_uq")) {
      throw new DomainError("AliasTaken");
    }
    // Dos envíos a la vez.
    if (isUniqueViolation(error, "membership_hospital_id_account_id_uq")) {
      throw new DomainError("AlreadyMember");
    }
    throw error;
  }
}
