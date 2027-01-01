// Ruta de la Biblioteca. Sin `resource`: la visibilidad la decide
// `moduleAccess` en el servicio.
import { DomainError, libraryQuerySchema, libraryResponseSchema } from "@aeris/shared";
import type { OpenAPIHono } from "@hono/zod-openapi";
import type { AppDeps } from "../app.js";
import { createRouter, defineRoute } from "../http/route.js";
import { listLibrary } from "./library.service.js";

export function libraryRoutes(app: AppDeps): OpenAPIHono {
  const router = createRouter();

  router.openapi(
    defineRoute({
      method: "get",
      path: "/library",
      auth: { action: "module.read" },
      "x-audience": "staff",
      request: { query: libraryQuerySchema },
      responses: {
        200: {
          description: "Lecturas por módulo",
          content: { "application/json": { schema: libraryResponseSchema } },
        },
      },
    }),
    async (c) => {
      const actor = c.get("actor");
      if (!actor) throw new DomainError("Unauthenticated");
      return c.json(await listLibrary(app, actor, c.req.valid("query")), 200);
    },
  );

  return router;
}
