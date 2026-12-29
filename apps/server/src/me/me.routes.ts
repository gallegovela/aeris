import { DomainError, meResponseSchema } from "@aeris/shared";
import type { OpenAPIHono } from "@hono/zod-openapi";
import type { AppDeps } from "../app.js";
import { createRouter, defineRoute } from "../http/route.js";
import { getMe } from "./me.service.js";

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

  return router;
}
