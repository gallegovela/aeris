// Rutas de `modules`. Las lecturas no llevan `resource`: la visibilidad la
// decide `moduleAccess` en el servicio.
import { findModule } from "@aeris/db";
import {
  createModuleSchema,
  DomainError,
  moduleDetailSchema,
  moduleIdSchema,
  moduleOptionsSchema,
  modulesResponseSchema,
  updateModuleSchema,
} from "@aeris/shared";
import { type OpenAPIHono, z } from "@hono/zod-openapi";
import type { Context } from "hono";
import type { AppDeps } from "../app.js";
import { createRouter, defineRoute } from "../http/route.js";
import {
  createModule,
  getModule,
  getModuleOptions,
  listModules,
  type ModuleDeps,
  setPublished,
  updateModule,
} from "./modules.service.js";

const json = <T>(schema: T) => ({ content: { "application/json": { schema } } });

function actorOf(c: Context) {
  const actor = c.get("actor");
  if (!actor) throw new DomainError("Unauthenticated");
  return actor;
}

export function moduleRoutes(app: AppDeps): OpenAPIHono {
  const router = createRouter();
  const deps: ModuleDeps = { db: app.db, now: app.now ?? (() => new Date()) };

  /** El itinerario del módulo, para comprobar el permiso de escritura. */
  const resource = async (c: Context) => {
    const membership = c.get("actor")?.membership;
    // Sin membresía, `decide` responde 403.
    if (!membership) return {};
    // Sin esto, un id mal formado falla en el `SELECT` antes de validarse.
    const id = moduleIdSchema.safeParse({ id: c.req.param("id") });
    if (!id.success) return null;
    const found = await findModule(deps.db, membership.hospitalId, id.data.id);
    return found && { hospitalId: membership.hospitalId, itineraryId: found.itineraryId };
  };
  const publish = {
    auth: { action: "module.publish", resource },
    "x-audience": "staff",
  } as const;

  router.openapi(
    defineRoute({
      method: "get",
      path: "/modules",
      auth: { action: "module.read" },
      "x-audience": "staff",
      responses: { 200: { description: "Catálogo", ...json(modulesResponseSchema) } },
    }),
    async (c) => c.json(await listModules(deps, actorOf(c)), 200),
  );

  router.openapi(
    defineRoute({
      method: "get",
      path: "/modules/{id}",
      auth: { action: "module.read" },
      "x-audience": "staff",
      request: { params: moduleIdSchema },
      responses: { 200: { description: "Ficha", ...json(moduleDetailSchema) } },
    }),
    async (c) => c.json(await getModule(deps, actorOf(c), c.req.valid("param").id), 200),
  );

  router.openapi(
    defineRoute({
      method: "get",
      path: "/module-options",
      auth: { action: "module.write" },
      "x-audience": "staff",
      responses: {
        200: { description: "Itinerarios y destinatarios", ...json(moduleOptionsSchema) },
      },
    }),
    async (c) => c.json(await getModuleOptions(deps, actorOf(c)), 200),
  );

  router.openapi(
    defineRoute({
      method: "post",
      path: "/modules",
      auth: { action: "module.write" },
      "x-audience": "staff",
      request: { body: json(createModuleSchema) },
      responses: { 201: { description: "Creado", ...json(z.object({ id: z.uuid() })) } },
    }),
    async (c) => c.json(await createModule(deps, actorOf(c), c.req.valid("json")), 201),
  );

  router.openapi(
    defineRoute({
      method: "put",
      path: "/modules/{id}",
      auth: { action: "module.write", resource },
      "x-audience": "staff",
      request: { params: moduleIdSchema, body: json(updateModuleSchema) },
      responses: { 204: { description: "Guardado" } },
    }),
    async (c) => {
      await updateModule(deps, actorOf(c), c.req.valid("param").id, c.req.valid("json"));
      return c.body(null, 204);
    },
  );

  router.openapi(
    defineRoute({
      ...publish,
      method: "post",
      path: "/modules/{id}/publish",
      request: { params: moduleIdSchema },
      responses: { 204: { description: "Publicado" } },
    }),
    async (c) => {
      await setPublished(deps, actorOf(c), c.req.valid("param").id, true);
      return c.body(null, 204);
    },
  );

  router.openapi(
    defineRoute({
      ...publish,
      method: "post",
      path: "/modules/{id}/unpublish",
      request: { params: moduleIdSchema },
      responses: { 204: { description: "Despublicado" } },
    }),
    async (c) => {
      await setPublished(deps, actorOf(c), c.req.valid("param").id, false);
      return c.body(null, 204);
    },
  );

  return router;
}
