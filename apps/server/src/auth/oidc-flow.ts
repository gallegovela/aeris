// Datos del intento de acceso externo, firmados para que el navegador no pueda
// alterarlos. El servidor no guarda nada.
import { createHmac, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import type { FlowChecks } from "./oidc.js";

export const OIDC_COOKIE = "aeris_oidc";
export const OIDC_TTL_MS = 600_000;

export interface OidcFlow extends FlowChecks {
  provider: string;
  expiresAt: number;
}

const flowSchema = z.object({
  provider: z.string(),
  state: z.string(),
  nonce: z.string().optional(),
  codeVerifier: z.string().optional(),
  expiresAt: z.number(),
});

const sign = (payload: string, key: Buffer) =>
  createHmac("sha256", key).update(payload).digest("base64url");

export function sealFlow(flow: OidcFlow, key: Buffer): string {
  const payload = Buffer.from(JSON.stringify(flow)).toString("base64url");
  return `${payload}.${sign(payload, key)}`;
}

/** `null`: ausente, firma distinta, no válido o caducado. */
export function openFlow(value: string | undefined, key: Buffer, now: Date): OidcFlow | null {
  const [payload, signature, ...rest] = value?.split(".") ?? [];
  if (!payload || !signature || rest.length > 0) return null;
  const expected = Buffer.from(sign(payload, key));
  const received = Buffer.from(signature);
  if (expected.length !== received.length || !timingSafeEqual(expected, received)) return null;

  let data: unknown;
  try {
    data = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
  } catch {
    return null;
  }
  const flow = flowSchema.safeParse(data);
  if (!flow.success || flow.data.expiresAt <= now.getTime()) return null;
  return flow.data;
}
