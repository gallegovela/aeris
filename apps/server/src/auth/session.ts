// Sesión por cookie: única vía para fijar el actor de una petición.
import {
  findActiveHospital,
  findCourses,
  findEnrollments,
  findMemberships,
  findPlatformRoles,
  findSession,
  type MembershipRecord,
  touchLastAccess,
  updateSession,
} from "@aeris/db";
import { type Actor, madridToday, resolveEnrollments } from "@aeris/shared";
import type { Context } from "hono";
import { deleteCookie, getCookie, setCookie } from "hono/cookie";
import type { AppDeps } from "../app.js";
import type { ActorResolver } from "../http/authorize.js";
import { hashToken } from "./tokens.js";

export const SESSION_COOKIE = "aeris_session";

const IDLE_MS = 12 * 3_600_000;
const MAX_MS = 30 * 24 * 3_600_000;
const RENEW_AFTER_MS = 5 * 60_000;

/** 12 h desde ahora, sin pasar de 30 días desde que se entró. */
export function sessionExpiry(createdAt: Date, now: Date): Date {
  return new Date(Math.min(now.getTime() + IDLE_MS, createdAt.getTime() + MAX_MS));
}

const cookieOptions = (appUrl: string) =>
  ({
    path: "/",
    httpOnly: true,
    sameSite: "Lax",
    // Con `http` (stack de pruebas) el navegador descartaría una cookie `Secure`.
    secure: new URL(appUrl).protocol === "https:",
  }) as const;

export function setSessionCookie(c: Context, token: string, appUrl: string): void {
  // La caducidad real la impone el servidor.
  setCookie(c, SESSION_COOKIE, token, { ...cookieOptions(appUrl), maxAge: MAX_MS / 1000 });
}

export function clearSessionCookie(c: Context, appUrl: string): void {
  deleteCookie(c, SESSION_COOKIE, cookieOptions(appUrl));
}

/** La membresía de la sesión, con el curso actual de cada inscripción. */
async function toActorMembership(
  db: AppDeps["db"],
  record: MembershipRecord,
  now: Date,
): Promise<NonNullable<Actor["membership"]>> {
  const { id, hospitalId, isAdmin, status } = record;
  const [stored, courses] = await Promise.all([
    findEnrollments(db, hospitalId, id),
    findCourses(db, hospitalId),
  ]);
  return {
    id,
    hospitalId,
    isAdmin,
    status,
    enrollments: resolveEnrollments(stored, courses, madridToday(now)),
  };
}

export function sessionResolver(deps: { db: AppDeps["db"]; now?: () => Date }): ActorResolver {
  const clock = deps.now ?? (() => new Date());

  return async (c) => {
    const token = getCookie(c, SESSION_COOKIE);
    if (!token) return null;
    const now = clock();
    const idHash = hashToken(token);
    const current = await findSession(deps.db, idHash, now);
    if (!current) return null;

    const { accountId } = current;
    const [platformRoles, memberships] = await Promise.all([
      findPlatformRoles(deps.db, accountId),
      findMemberships(deps.db, accountId),
    ]);
    const changes: Parameters<typeof updateSession>[2] = {};
    let membership = null;
    let needsHospitalChoice = false;

    const isPlatform = platformRoles.includes("platform_admin");

    if (current.activeHospitalId !== null) {
      membership = memberships.find((m) => m.hospitalId === current.activeHospitalId) ?? null;
      if (membership) {
        // Se ha hecho miembro mientras consultaba el hospital.
        if (current.activeMembershipId === null) changes.activeMembershipId = membership.id;
      } else if (!isPlatform || !(await findActiveHospital(deps.db, current.activeHospitalId))) {
        // Sin rol de plataforma o con el hospital archivado: como una baja.
        return null;
      }
    } else {
      const active = memberships.filter((m) => m.status === "active");
      const [only] = active;
      if (active.length === 1 && only) {
        // Aceptada con la sesión abierta (CA-AUT-16): se guarda.
        membership = only;
        changes.activeHospitalId = only.hospitalId;
        changes.activeMembershipId = only.id;
      } else if (active.length > 1) {
        needsHospitalChoice = true;
      } else {
        membership = memberships[0] ?? null;
      }
    }

    if (now.getTime() - current.lastSeenAt.getTime() > RENEW_AFTER_MS) {
      changes.lastSeenAt = now;
      changes.expiresAt = sessionExpiry(current.createdAt, now);
    }
    if (Object.keys(changes).length > 0) await updateSession(deps.db, idHash, changes);

    // Último acceso: solo el día y una escritura diaria como máximo (RF-DSH-09).
    if (membership?.status === "active") {
      await touchLastAccess(deps.db, membership.hospitalId, membership.id, madridToday(now));
    }

    // El hospital de la sesión, incluido el que se acaba de guardar.
    const activeHospitalId = current.activeHospitalId ?? changes.activeHospitalId ?? null;

    return {
      accountId,
      platformRoles,
      membership: membership ? await toActorMembership(deps.db, membership, now) : null,
      needsHospitalChoice,
      platformView:
        isPlatform && activeHospitalId !== null ? { hospitalId: activeHospitalId } : null,
    };
  };
}
