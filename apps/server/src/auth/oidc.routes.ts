// Rutas del acceso con proveedores externos. Son genéricas: un proveedor inactivo
// no tiene botón ni rutas.
import { randomBytes } from "node:crypto";
import { authProvidersResponseSchema, DomainError } from "@aeris/shared";
import { type OpenAPIHono, z } from "@hono/zod-openapi";
import { deleteCookie, getCookie, setCookie } from "hono/cookie";
import type { AppDeps } from "../app.js";
import { createRouter, defineRoute } from "../http/route.js";
import { clientIp } from "./client-ip.js";
import { OIDC_COOKIE, OIDC_TTL_MS, openFlow, sealFlow } from "./oidc-flow.js";
import { finishLogin, type OidcDeps, startLogin } from "./oidc.service.js";
import { allowOidc } from "./rate-limit.js";
import { SESSION_COOKIE, setSessionCookie } from "./session.js";

const open = { auth: "public", "x-audience": "public" } as const;
const params = { params: z.object({ provider: z.string() }) };

export function oidcRoutes(app: AppDeps): OpenAPIHono {
  const router = createRouter();
  const deps: OidcDeps = { db: app.db, appUrl: app.appUrl, now: app.now ?? (() => new Date()) };
  const providers = app.providers ?? [];
  // Sin variable propia: un reinicio solo obliga a volver a pulsar el botón.
  const key = randomBytes(32);
  const cookie = {
    path: "/api/auth/oidc",
    httpOnly: true,
    sameSite: "Lax",
    secure: new URL(app.appUrl).protocol === "https:",
  } as const;

  const activeProvider = (id: string) => {
    const provider = providers.find((candidate) => candidate.id === id);
    if (!provider) throw new DomainError("NotFound");
    return provider;
  };

  router.openapi(
    defineRoute({
      ...open,
      method: "get",
      path: "/auth/providers",
      responses: {
        200: {
          description: "Proveedores activos",
          content: { "application/json": { schema: authProvidersResponseSchema } },
        },
      },
    }),
    async (c) => {
      if (!(await allowOidc(deps.db, "providers", clientIp(c), deps.now()))) {
        throw new DomainError("RateLimited");
      }
      return c.json({ providers: providers.map(({ id, label }) => ({ id, label })) }, 200);
    },
  );

  router.openapi(
    defineRoute({
      ...open,
      method: "get",
      path: "/auth/oidc/{provider}/start",
      request: params,
      responses: { 302: { description: "Al proveedor, o a `/acceso` con el motivo" } },
    }),
    async (c) => {
      const provider = activeProvider(c.req.valid("param").provider);
      const { location, flow } = await startLogin(deps, provider, clientIp(c));
      c.header("Cache-Control", "no-store");
      if (flow) {
        setCookie(c, OIDC_COOKIE, sealFlow(flow, key), { ...cookie, maxAge: OIDC_TTL_MS / 1000 });
      }
      return c.redirect(location, 302);
    },
  );

  router.openapi(
    defineRoute({
      ...open,
      method: "get",
      path: "/auth/oidc/{provider}/callback",
      request: params,
      responses: { 302: { description: "A `/` con sesión, o a `/acceso` con el motivo" } },
    }),
    async (c) => {
      const provider = activeProvider(c.req.valid("param").provider);
      const flow = openFlow(getCookie(c, OIDC_COOKIE), key, deps.now());
      // Se borra siempre, acabe como acabe.
      deleteCookie(c, OIDC_COOKIE, cookie);
      const { location, session } = await finishLogin(deps, provider, {
        flow,
        search: new URL(c.req.url).search,
        previousSession: getCookie(c, SESSION_COOKIE),
        ip: clientIp(c),
      });
      c.header("Cache-Control", "no-store");
      if (session) setSessionCookie(c, session, deps.appUrl);
      return c.redirect(location, 302);
    },
  );

  return router;
}
