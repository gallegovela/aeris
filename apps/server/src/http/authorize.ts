// Contrato de actor: quién hace la petición y si puede hacerla.
import { type Action, type Actor, decide, type Decision, DomainError } from "@aeris/shared";
import type { ErrorCode, Resource } from "@aeris/shared";
import type { Context, MiddlewareHandler } from "hono";

export type ActorResolver = (c: Context) => Promise<Actor | null>;

declare module "hono" {
  interface ContextVariableMap {
    actor: Actor | null;
  }
}

export function actorContext(resolve: ActorResolver): MiddlewareHandler {
  return async (c, next) => {
    c.set("actor", await resolve(c));
    await next();
  };
}

export type RouteAuth =
  | "public"
  // Basta con sesión, sin exigir membresía (`GET /api/me`, cerrar sesión, solicitar perfil).
  | "session"
  | { action: Action; resource?: (c: Context) => Promise<Resource | null> };

const DENIALS: Record<Exclude<Decision, "allow">, ErrorCode> = {
  forbidden: "Forbidden",
  not_active: "ProfileNotActive",
  not_found: "NotFound",
  no_hospital: "NoActiveHospital",
};

export function authorize(auth: Exclude<RouteAuth, "public">): MiddlewareHandler {
  return async (c, next) => {
    const actor = c.get("actor");
    if (!actor) throw new DomainError("Unauthenticated");

    if (auth !== "session") {
      let resource: Resource | undefined;
      if (auth.resource) {
        const loaded = await auth.resource(c);
        if (!loaded) throw new DomainError("NotFound");
        resource = loaded;
      }
      const decision = decide(actor, auth.action, resource);
      if (decision !== "allow") throw new DomainError(DENIALS[decision]);
    }
    await next();
  };
}
