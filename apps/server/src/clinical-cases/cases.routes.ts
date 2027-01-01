// Rutas de `clinical-cases`. El recurso de permiso docente es el itinerario del módulo.
import { findCase, findModule } from "@aeris/db";
import {
  caseDecisionInputSchema,
  caseDetailSchema,
  caseIdSchema,
  caseInputSchema,
  caseListSchema,
  caseStaffListSchema,
  caseViewSchema,
  DomainError,
  moduleIdSchema,
  readScope,
} from "@aeris/shared";
import { type OpenAPIHono, z } from "@hono/zod-openapi";
import type { Context } from "hono";
import type { AppDeps } from "../app.js";
import { createRouter, defineRoute } from "../http/route.js";
import {
  type CaseDeps,
  createCase,
  decideCase,
  getCaseStaff,
  getResidentCase,
  listCasesStaff,
  listResidentCases,
  updateCase,
} from "./cases.service.js";

const json = <T>(schema: T) => ({ content: { "application/json": { schema } } });

function actorOf(c: Context) {
  const actor = c.get("actor");
  if (!actor) throw new DomainError("Unauthenticated");
  return actor;
}

export function casesRoutes(app: AppDeps): OpenAPIHono {
  const router = createRouter();
  const deps: CaseDeps = { db: app.db, now: app.now ?? (() => new Date()) };

  /** Las lecturas alcanzan la consulta de plataforma; las escrituras, no. */
  type Mode = "read" | "write";
  const hospitalOf = (c: Context, mode: Mode) => {
    const actor = actorOf(c);
    return mode === "read" ? readScope(actor)?.hospitalId : actor.membership?.hospitalId;
  };
  const itineraryOf = async (hospitalId: string, moduleId: string) => {
    const found = await findModule(deps.db, hospitalId, moduleId);
    return found && { hospitalId, itineraryId: found.itineraryId };
  };
  // Sin hospital, `decide` responde 403. Un id mal formado es 404.
  const moduleResource = (mode: Mode) => async (c: Context) => {
    const hospitalId = hospitalOf(c, mode);
    if (!hospitalId) return {};
    const params = moduleIdSchema.safeParse({ id: c.req.param("id") });
    return params.success ? itineraryOf(hospitalId, params.data.id) : null;
  };
  const caseResource = (mode: Mode) => async (c: Context) => {
    const hospitalId = hospitalOf(c, mode);
    if (!hospitalId) return {};
    const params = caseIdSchema.safeParse({ id: c.req.param("id") });
    if (!params.success) return null;
    const found = await findCase(deps.db, hospitalId, params.data.id);
    return found && itineraryOf(hospitalId, found.moduleId);
  };

  const staff = { "x-audience": "staff" } as const;
  const self = { "x-audience": "self", auth: { action: "case.decide" } } as const;

  router.openapi(
    defineRoute({
      ...staff,
      method: "get",
      path: "/modules/{id}/cases/manage",
      auth: { action: "case.read", resource: moduleResource("read") },
      request: { params: moduleIdSchema },
      responses: { 200: { description: "Casos del módulo", ...json(caseStaffListSchema) } },
    }),
    async (c) => c.json(await listCasesStaff(deps, actorOf(c), c.req.valid("param").id), 200),
  );

  router.openapi(
    defineRoute({
      ...staff,
      method: "post",
      path: "/modules/{id}/cases",
      auth: { action: "case.write", resource: moduleResource("write") },
      request: { params: moduleIdSchema, body: json(caseInputSchema) },
      responses: { 201: { description: "Creado", ...json(z.object({ id: z.uuid() })) } },
    }),
    async (c) => {
      const { id } = c.req.valid("param");
      return c.json(await createCase(deps, actorOf(c), id, c.req.valid("json")), 201);
    },
  );

  router.openapi(
    defineRoute({
      ...staff,
      method: "get",
      path: "/cases/{id}/manage",
      auth: { action: "case.read", resource: caseResource("read") },
      request: { params: caseIdSchema },
      responses: { 200: { description: "Caso", ...json(caseDetailSchema) } },
    }),
    async (c) => c.json(await getCaseStaff(deps, actorOf(c), c.req.valid("param").id), 200),
  );

  router.openapi(
    defineRoute({
      ...staff,
      method: "put",
      path: "/cases/{id}",
      auth: { action: "case.write", resource: caseResource("write") },
      request: { params: caseIdSchema, body: json(caseInputSchema) },
      responses: { 204: { description: "Guardado" } },
    }),
    async (c) => {
      await updateCase(deps, actorOf(c), c.req.valid("param").id, c.req.valid("json"));
      return c.body(null, 204);
    },
  );

  router.openapi(
    defineRoute({
      ...self,
      method: "get",
      path: "/modules/{id}/cases",
      request: { params: moduleIdSchema },
      responses: { 200: { description: "Casos publicados", ...json(caseListSchema) } },
    }),
    async (c) => c.json(await listResidentCases(deps, actorOf(c), c.req.valid("param").id), 200),
  );

  router.openapi(
    defineRoute({
      ...self,
      method: "get",
      path: "/cases/{id}",
      request: { params: caseIdSchema },
      responses: { 200: { description: "Caso", ...json(caseViewSchema) } },
    }),
    async (c) => c.json(await getResidentCase(deps, actorOf(c), c.req.valid("param").id), 200),
  );

  router.openapi(
    defineRoute({
      ...self,
      method: "post",
      path: "/cases/{id}/decision",
      request: { params: caseIdSchema, body: json(caseDecisionInputSchema) },
      responses: { 200: { description: "Decidido", ...json(caseViewSchema) } },
    }),
    async (c) => {
      const { id } = c.req.valid("param");
      return c.json(await decideCase(deps, actorOf(c), id, c.req.valid("json")), 200);
    },
  );

  return router;
}
