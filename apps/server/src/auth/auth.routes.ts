import {
  acceptInvitationSchema,
  DomainError,
  magicLinkRequestSchema,
  membershipSchema,
  redeemRequestSchema,
  switchHospitalRequestSchema,
} from "@aeris/shared";
import type { OpenAPIHono } from "@hono/zod-openapi";
import type { Context } from "hono";
import { getCookie } from "hono/cookie";
import type { AppDeps } from "../app.js";
import { createRouter, defineRoute } from "../http/route.js";
import {
  acceptInvitation,
  type AuthDeps,
  issueMagicLink,
  logout,
  redeemToken,
  switchHospital,
} from "./auth.service.js";
import { clientIp } from "./client-ip.js";
import { allowMagicLink } from "./rate-limit.js";
import { clearSessionCookie, SESSION_COOKIE, setSessionCookie } from "./session.js";

const open = { auth: "public", "x-audience": "public" } as const;
const own = { auth: "session", "x-audience": "self" } as const;

const json = <T>(schema: T) => ({ body: { content: { "application/json": { schema } } } });

function actorOf(c: Context) {
  const actor = c.get("actor");
  if (!actor) throw new DomainError("Unauthenticated");
  return actor;
}

export function authRoutes(app: AppDeps): OpenAPIHono {
  const router = createRouter();
  const deps: AuthDeps = {
    db: app.db,
    mailer: app.mailer,
    appUrl: app.appUrl,
    now: app.now ?? (() => new Date()),
  };

  router.openapi(
    defineRoute({
      ...open,
      method: "post",
      path: "/auth/magic-link",
      request: json(magicLinkRequestSchema),
      responses: { 202: { description: "Aceptada, tenga o no acceso el correo" } },
    }),
    async (c) => {
      const { email } = c.req.valid("json");
      const allowed = await allowMagicLink(deps.db, { email, ip: clientIp(c) }, deps.now());
      if (!allowed) throw new DomainError("RateLimited");
      // Sin esperar: el tiempo de respuesta no delata quién tiene acceso.
      void issueMagicLink(deps, email);
      return c.body(null, 202);
    },
  );

  router.openapi(
    defineRoute({
      ...open,
      method: "post",
      path: "/auth/redeem",
      request: json(redeemRequestSchema),
      responses: { 204: { description: "Sesión iniciada" } },
    }),
    async (c) => {
      const { token } = c.req.valid("json");
      const session = await redeemToken(deps, token, getCookie(c, SESSION_COOKIE));
      setSessionCookie(c, session, deps.appUrl);
      return c.body(null, 204);
    },
  );

  router.openapi(
    defineRoute({
      ...own,
      method: "post",
      path: "/auth/logout",
      responses: { 204: { description: "Sesión cerrada" } },
    }),
    async (c) => {
      await logout(deps, getCookie(c, SESSION_COOKIE));
      clearSessionCookie(c, deps.appUrl);
      return c.body(null, 204);
    },
  );

  router.openapi(
    defineRoute({
      ...own,
      method: "post",
      path: "/session/switch",
      request: json(switchHospitalRequestSchema),
      responses: { 204: { description: "Hospital cambiado, con sesión nueva" } },
    }),
    async (c) => {
      const { hospitalId } = c.req.valid("json");
      const session = await switchHospital(
        deps,
        actorOf(c),
        getCookie(c, SESSION_COOKIE),
        hospitalId,
      );
      setSessionCookie(c, session, deps.appUrl);
      return c.body(null, 204);
    },
  );

  router.openapi(
    defineRoute({
      ...own,
      method: "post",
      path: "/memberships/accept",
      request: json(acceptInvitationSchema),
      responses: {
        201: {
          description: "Invitación aceptada: membresía activa",
          content: { "application/json": { schema: membershipSchema } },
        },
      },
    }),
    async (c) => c.json(await acceptInvitation(deps, actorOf(c), c.req.valid("json")), 201),
  );

  return router;
}
