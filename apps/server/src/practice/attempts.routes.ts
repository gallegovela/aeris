// Rutas de los simulacros. Todas `self` y sin recurso: de quién es cada intento y
// quién puede simular cada módulo lo decide el servicio.
import { randomInt } from "node:crypto";
import {
  attemptConfigSchema,
  attemptItemParamsSchema,
  attemptModuleParamsSchema,
  attemptParamsSchema,
  attemptSchema,
  attemptSetupSchema,
  attemptsResponseSchema,
  DomainError,
  saveSelectionSchema,
} from "@aeris/shared";
import type { OpenAPIHono } from "@hono/zod-openapi";
import type { Context } from "hono";
import type { AppDeps } from "../app.js";
import { createRouter, defineRoute } from "../http/route.js";
import {
  type AttemptDeps,
  createAttempt,
  getAttempt,
  getAttemptSetup,
  listAttempts,
  saveSelection,
  submitAttempt,
} from "./attempts.service.js";

const json = <T>(schema: T) => ({ content: { "application/json": { schema } } });

function actorOf(c: Context) {
  const actor = c.get("actor");
  if (!actor) throw new DomainError("Unauthenticated");
  return actor;
}

export function attemptRoutes(app: AppDeps): OpenAPIHono {
  const router = createRouter();
  const deps: AttemptDeps = {
    db: app.db,
    now: app.now ?? (() => new Date()),
    randomInt: (max) => randomInt(max),
  };
  const own = { "x-audience": "self", auth: { action: "attempt.use" } } as const;

  router.openapi(
    defineRoute({
      ...own,
      method: "get",
      path: "/modules/{moduleId}/attempts/setup",
      request: { params: attemptModuleParamsSchema },
      responses: { 200: { description: "Opciones", ...json(attemptSetupSchema) } },
    }),
    async (c) => {
      const { moduleId } = c.req.valid("param");
      return c.json(await getAttemptSetup(deps, actorOf(c), moduleId), 200);
    },
  );

  router.openapi(
    defineRoute({
      ...own,
      method: "post",
      path: "/modules/{moduleId}/attempts",
      request: { params: attemptModuleParamsSchema, body: json(attemptConfigSchema) },
      responses: { 201: { description: "Creado", ...json(attemptSchema) } },
    }),
    async (c) => {
      const { moduleId } = c.req.valid("param");
      const config = c.req.valid("json");
      return c.json(await createAttempt(deps, actorOf(c), moduleId, config), 201);
    },
  );

  router.openapi(
    defineRoute({
      ...own,
      method: "get",
      path: "/attempts",
      responses: { 200: { description: "Historial", ...json(attemptsResponseSchema) } },
    }),
    async (c) => c.json(await listAttempts(deps, actorOf(c)), 200),
  );

  router.openapi(
    defineRoute({
      ...own,
      method: "get",
      path: "/attempts/{attemptId}",
      request: { params: attemptParamsSchema },
      responses: { 200: { description: "Intento", ...json(attemptSchema) } },
    }),
    async (c) => {
      const { attemptId } = c.req.valid("param");
      return c.json(await getAttempt(deps, actorOf(c), attemptId), 200);
    },
  );

  router.openapi(
    defineRoute({
      ...own,
      method: "put",
      path: "/attempts/{attemptId}/items/{itemId}",
      request: { params: attemptItemParamsSchema, body: json(saveSelectionSchema) },
      responses: { 204: { description: "Guardada" } },
    }),
    async (c) => {
      const { attemptId, itemId } = c.req.valid("param");
      await saveSelection(deps, actorOf(c), attemptId, itemId, c.req.valid("json").selected);
      return c.body(null, 204);
    },
  );

  router.openapi(
    defineRoute({
      ...own,
      method: "post",
      path: "/attempts/{attemptId}/submit",
      request: { params: attemptParamsSchema },
      responses: { 200: { description: "Corrección", ...json(attemptSchema) } },
    }),
    async (c) => {
      const { attemptId } = c.req.valid("param");
      return c.json(await submitAttempt(deps, actorOf(c), attemptId), 200);
    },
  );

  return router;
}
