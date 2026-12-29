// Rechaza cambios de estado pedidos desde otro origen (RF-AUT-15).
import { DomainError } from "@aeris/shared";
import type { MiddlewareHandler } from "hono";

const SAFE_METHODS = ["GET", "HEAD", "OPTIONS"];

export function originGuard(appUrl: string): MiddlewareHandler {
  const allowed = new URL(appUrl).origin;
  return async (c, next) => {
    if (!SAFE_METHODS.includes(c.req.method)) {
      const origin = c.req.header("origin");
      // Sin cabecera se admite: los navegadores la envían en todo POST de otro origen.
      if (origin !== undefined && origin !== allowed) throw new DomainError("Forbidden");
    }
    await next();
  };
}
