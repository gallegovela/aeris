import { isIP } from "node:net";
import { getConnInfo } from "@hono/node-server/conninfo";
import type { Context } from "hono";

/**
 * `X-Real-IP` la sobrescribe el nginx del host. `X-Forwarded-For` no se lee:
 * el cliente puede fijarla.
 */
export function clientIp(c: Context): string {
  const real = c.req.header("x-real-ip");
  if (real !== undefined && isIP(real) !== 0) return real;
  try {
    return getConnInfo(c).remote.address ?? "unknown";
  } catch {
    // Sin socket (peticiones hechas en proceso).
    return "unknown";
  }
}
