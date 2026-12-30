// Acceso por enlace, cambio de hospital y aceptación de invitaciones.
import {
  canReceiveLink,
  consumeMagicLink,
  createMember,
  createSession,
  deleteSession,
  ensureAccount,
  findAccount,
  findCourses,
  findMembership,
  findMemberships,
  findSession,
  insertMagicLink,
  isUniqueViolation,
  lockInvitation,
  markEmailVerified,
  markInvitationUsed,
  replaceInvitationCourses,
  updateAccountNames,
} from "@aeris/db";
import {
  type AcceptInvitation,
  type Actor,
  DomainError,
  invitedStoredCourseId,
  madridToday,
  type MembershipView,
} from "@aeris/shared";
import { sql } from "drizzle-orm";
import type { AppDeps } from "../app.js";
import { rebaseCourses } from "../courses/rebase.js";
import { logger } from "../logger.js";
import { toMembershipView } from "../me/me.service.js";
import { addressSecrets, diagnose, type MailTrace, sanitize } from "./mail-log.js";
import { sessionExpiry } from "./session.js";
import { hashToken, newToken } from "./tokens.js";

const LINK_MS = 15 * 60_000;

export type AuthDeps = Pick<
  AppDeps,
  "db" | "mailer" | "appUrl" | "smtpSecrets" | "smtpUnreliable"
> & { now: () => Date };

/** Todo lo que depende de si hay acceso: se lanza sin esperarlo (RF-AUT-02). */
export async function issueMagicLink(
  deps: AuthDeps,
  email: string,
  trace: MailTrace,
): Promise<void> {
  const address = email.toLowerCase();
  const secrets = [...(deps.smtpSecrets ?? []), ...addressSecrets(address)];
  const started = performance.now();
  const durationMs = () => Math.round(performance.now() - started);
  let stage: "comprobar acceso" | "guardar enlace" | "enviar" = "comprobar acceso";
  try {
    if (!(await canReceiveLink(deps.db, address))) {
      logger.info(
        { event: "mail.no_access", ...trace },
        "no se envía el enlace: el correo no tiene acceso",
      );
      return;
    }
    stage = "guardar enlace";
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
    stage = "enviar";
    logger.info({ event: "mail.sending", ...trace }, "enviando el enlace");
    const { messageId, response } = await deps.mailer.sendMagicLink(address, url);
    logger.info(
      {
        event: "mail.accepted",
        ...trace,
        durationMs: durationMs(),
        ...(messageId ? { messageId } : {}),
        ...(response ? { response: sanitize(response, secrets) } : {}),
      },
      "enlace aceptado por el servidor de correo",
    );
  } catch (error) {
    logger.error(
      {
        event: "mail.failed",
        ...trace,
        stage,
        durationMs: durationMs(),
        error: diagnose(error, secrets, { omitMessage: deps.smtpUnreliable }),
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

/**
 * Crea la membresía activa con lo que concede la invitación (RF-CUR-05); del
 * cliente solo llegan el hospital, el alias, el nombre y los apellidos.
 */
export async function acceptInvitation(
  deps: AuthDeps,
  actor: Actor,
  input: AcceptInvitation,
): Promise<MembershipView> {
  const now = deps.now();
  const today = madridToday(now);
  const { hospitalId, alias, firstName, lastName } = input;

  try {
    return await deps.db.transaction(async (tx) => {
      const account = await findAccount(tx, actor.accountId);
      if (!account) throw new DomainError("Unauthenticated");

      // Único caso en que se acepta un hospital del cliente: se valida con la invitación.
      const invitation = await lockInvitation(tx, hospitalId, account.email);
      // Una invitación nunca modifica ni reactiva una membresía que ya existe.
      if (await findMembership(tx, hospitalId, account.id)) {
        throw new DomainError("AlreadyMember");
      }
      if (!invitation) throw new DomainError("NotInvited");

      const courses = await findCourses(tx, hospitalId);
      const { isAdmin, courses: granted } = invitation;
      // No se usa `validateGrant`: un aniversario puede juntar residente y tutor
      // en un curso, y se admite (RF-CUR-04).
      const resident = granted.some((item) => item.role === "resident");
      if ((!isAdmin && granted.length === 0) || (isAdmin && resident)) {
        throw new DomainError("NotInvited");
      }
      const enrollments = granted.map((item) => ({
        itineraryId: item.itineraryId,
        courseId: invitedStoredCourseId(item, invitation.joinDate, courses),
        role: item.role,
        joinDate: item.role === "resident" ? invitation.joinDate : null,
      }));

      await updateAccountNames(tx, account.id, { firstName, lastName });
      const { id } = await createMember(tx, {
        hospitalId,
        accountId: account.id,
        alias,
        isAdmin,
        enrollments,
      });
      // La lista de aceptadas muestra el curso del día de aceptación.
      await replaceInvitationCourses(
        tx,
        hospitalId,
        invitation.id,
        rebaseCourses(granted, invitation.joinDate, courses, today),
      );
      await markInvitationUsed(tx, hospitalId, invitation.id, now);
      return toMembershipView(
        tx,
        { id, hospitalId, alias, isAdmin, status: "active" },
        today,
      );
    });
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
