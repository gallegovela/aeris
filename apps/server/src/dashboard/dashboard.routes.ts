import {
  adminDashboardSchema,
  DomainError,
  platformDashboardSchema,
  tutorDashboardSchema,
} from "@aeris/shared";
import type { OpenAPIHono } from "@hono/zod-openapi";
import type { Context } from "hono";
import type { AppDeps } from "../app.js";
import { createRouter, defineRoute } from "../http/route.js";
import { adminDashboard, platformDashboard, tutorDashboardFor } from "./dashboard.service.js";

const json = <T>(schema: T) => ({ content: { "application/json": { schema } } });

function actorOf(c: Context) {
  const actor = c.get("actor");
  if (!actor) throw new DomainError("Unauthenticated");
  return actor;
}

export function dashboardRoutes(app: AppDeps): OpenAPIHono {
  const router = createRouter();
  const deps = { db: app.db, now: app.now ?? (() => new Date()) };

  router.openapi(
    defineRoute({
      method: "get",
      path: "/dashboard/admin",
      auth: { action: "dashboard.admin" },
      "x-audience": "staff",
      responses: {
        200: { description: "Cifras del hospital", ...json(adminDashboardSchema) },
      },
    }),
    async (c) => c.json(await adminDashboard(deps, actorOf(c)), 200),
  );

  router.openapi(
    defineRoute({
      method: "get",
      path: "/dashboard/tutor",
      auth: { action: "dashboard.tutor" },
      "x-audience": "staff",
      responses: {
        200: { description: "Cifras de sus cursos", ...json(tutorDashboardSchema) },
      },
    }),
    async (c) => c.json(await tutorDashboardFor(deps, actorOf(c)), 200),
  );

  router.openapi(
    defineRoute({
      method: "get",
      path: "/dashboard/platform",
      auth: { action: "dashboard.platform" },
      "x-audience": "platform",
      responses: {
        200: { description: "Cifras de todos los hospitales", ...json(platformDashboardSchema) },
      },
    }),
    async (c) => c.json(await platformDashboard(deps), 200),
  );

  return router;
}
