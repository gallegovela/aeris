// Rutas de «Mi progreso» y «Seguimiento»: solo lecturas.
import {
  DomainError,
  progressResponseSchema,
  trackingQuerySchema,
  trackingResponseSchema,
} from "@aeris/shared";
import type { OpenAPIHono } from "@hono/zod-openapi";
import type { Context } from "hono";
import type { AppDeps } from "../app.js";
import { createRouter, defineRoute } from "../http/route.js";
import { getTracking, myProgress } from "./tracking.service.js";

const json = <T>(schema: T) => ({ content: { "application/json": { schema } } });

function actorOf(c: Context) {
  const actor = c.get("actor");
  if (!actor) throw new DomainError("Unauthenticated");
  return actor;
}

export function trackingRoutes(app: AppDeps): OpenAPIHono {
  const router = createRouter();
  const deps = { db: app.db, now: app.now ?? (() => new Date()) };

  router.openapi(
    defineRoute({
      method: "get",
      path: "/progress",
      auth: { action: "progress.read" },
      "x-audience": "self",
      responses: {
        200: { description: "Avance propio por módulo", ...json(progressResponseSchema) },
      },
    }),
    async (c) => c.json(await myProgress(deps, actorOf(c)), 200),
  );

  router.openapi(
    defineRoute({
      method: "get",
      path: "/tracking",
      auth: { action: "tracking.read" },
      "x-audience": "staff",
      request: { query: trackingQuerySchema },
      responses: {
        200: { description: "Cumplimiento por residente y módulo", ...json(trackingResponseSchema) },
      },
    }),
    async (c) => c.json(await getTracking(deps, actorOf(c), c.req.valid("query")), 200),
  );

  return router;
}
