// Límite de solicitudes de enlace (RF-AUT-08). Las rechazadas también cuentan.
import { countRateHit } from "@aeris/db";
import type { AppDeps } from "../app.js";
import { hashToken } from "./tokens.js";

export const MAGIC_LINK_LIMITS = { perEmail: 5, perIp: 20, windowMs: 3_600_000 } as const;

export type RateLimitKind = "ip" | "correo";

/** Devuelve el límite superado, o `null` si la solicitud se admite. */
export async function allowMagicLink(
  db: AppDeps["db"],
  input: { email: string; ip: string },
  now: Date,
): Promise<RateLimitKind | null> {
  const { perEmail, perIp, windowMs } = MAGIC_LINK_LIMITS;
  // Primero la IP: una IP bloqueada no gasta el cupo de un correo.
  const byIp = await countRateHit(db, `ip:${hashToken(input.ip)}`, now, windowMs);
  if (byIp > perIp) return "ip";
  const emailKey = `email:${hashToken(input.email.toLowerCase())}`;
  return (await countRateHit(db, emailKey, now, windowMs)) <= perEmail ? null : "correo";
}
