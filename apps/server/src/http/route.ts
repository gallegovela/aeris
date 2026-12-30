// Declaración de rutas (RF-REG-12): toda ruta de `/api` indica permiso y audiencia.
import { type Action, type PermissionRule, PERMISSIONS, PLATFORM_READS } from "@aeris/shared";
import { createRoute, OpenAPIHono, type RouteConfig } from "@hono/zod-openapi";
import { authorize, type RouteAuth } from "./authorize.js";
import { errorResponse } from "./errors.js";

/**
 * `self`: solo datos de quien llama (puede incluir los privados). `staff`: puede
 * llegar a tutor o admin con datos de otras personas o compartidos.
 */
export type Audience = "public" | "self" | "staff" | "platform";

export const PUBLIC_ROUTES = [
  "GET /api/health",
  "GET /api/openapi.json",
  "POST /api/auth/magic-link",
  "POST /api/auth/redeem",
  "GET /api/auth/providers",
  "GET /api/auth/oidc/{provider}/start",
  "GET /api/auth/oidc/{provider}/callback",
] as const;

export function createRouter(): OpenAPIHono {
  return new OpenAPIHono({
    defaultHook: (result, c) => {
      if (!result.success) return errorResponse(c, "ValidationError");
    },
  });
}

const isPlatformAction = (action: Action): boolean => {
  const rule: PermissionRule = PERMISSIONS[action];
  return rule.scope === "platform";
};

/** La consulta de plataforma alcanza estas acciones: solo pueden ser lecturas. */
const isPlatformRead = (action: Action): boolean =>
  (PLATFORM_READS as readonly Action[]).includes(action);

function assertCoherent(auth: RouteAuth, audience: Audience, method: string): void {
  if (typeof auth === "object" && isPlatformRead(auth.action) && method !== "get") {
    throw new Error("Una acción de lectura de plataforma solo va en rutas GET");
  }
  if ((auth === "public") !== (audience === "public")) {
    throw new Error('Una ruta pública usa auth "public" y audiencia "public"');
  }
  const platformAction = typeof auth === "object" && isPlatformAction(auth.action);
  if (platformAction !== (audience === "platform")) {
    throw new Error('La audiencia "platform" va con las acciones de ámbito plataforma');
  }
}

export function defineRoute<
  P extends string,
  R extends Omit<RouteConfig, "path"> & { path: P; auth: RouteAuth; "x-audience": Audience },
>(config: R) {
  const { auth, ...route } = config;
  assertCoherent(auth, config["x-audience"], config.method);

  // `authorize` va primero: 401 y 403 salen antes que 422.
  const own = config.middleware ? [config.middleware].flat() : [];
  const middleware = auth === "public" ? own : [authorize(auth), ...own];
  // Sin `required`, una petición sin `Content-Type` no valida el cuerpo.
  const body = config.request?.body;
  const request = body
    ? { request: { ...config.request, body: { ...body, required: true } } }
    : {};

  return createRoute({
    ...route,
    ...request,
    middleware,
    "x-auth": typeof auth === "object" ? auth.action : auth,
  } as unknown as Omit<R, "auth"> & { path: P });
}
