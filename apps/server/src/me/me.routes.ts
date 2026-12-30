import { DomainError, meResponseSchema, profileUpdateSchema } from "@aeris/shared";
import type { OpenAPIHono } from "@hono/zod-openapi";
import type { AppDeps } from "../app.js";
import { createRouter, defineRoute } from "../http/route.js";
import { getMe, updateProfile } from "./me.service.js";

export function meRoutes(deps: AppDeps): OpenAPIHono {
  const router = createRouter();
  const now = deps.now ?? (() => new Date());

  router.openapi(
    defineRoute({
      method: "get",
      path: "/me",
      auth: "session",
      "x-audience": "self",
      responses: {
        200: {
          description: "Cuenta, hospital activo y membresías",
          content: { "application/json": { schema: meResponseSchema } },
        },
      },
    }),
    async (c) => {
      const actor = c.get("actor");
      if (!actor) throw new DomainError("Unauthenticated");
      return c.json(await getMe(deps.db, actor, now()), 200);
    },
  );

  router.openapi(
    defineRoute({
      method: "patch",
      path: "/me/profile",
      auth: "session",
      "x-audience": "self",
      request: { body: { content: { "application/json": { schema: profileUpdateSchema } } } },
      responses: { 204: { description: "Datos guardados" } },
    }),
    async (c) => {
      const actor = c.get("actor");
      if (!actor) throw new DomainError("Unauthenticated");
      await updateProfile(deps.db, actor, c.req.valid("json"));
      return c.body(null, 204);
    },
  );

  return router;
}
