// Rutas de `achievements`. El recurso de permiso es el logro y su titular.
import { findAchievement, findMemberStatus } from "@aeris/db";
import {
  achievementIdSchema,
  achievementInputSchema,
  achievementReviewListSchema,
  achievementSummarySchema,
  achievementYearSchema,
  DomainError,
  madridToday,
  myAchievementsSchema,
  reviewInputSchema,
} from "@aeris/shared";
import { type OpenAPIHono, z } from "@hono/zod-openapi";
import type { Context } from "hono";
import type { AppDeps } from "../app.js";
import { residentCourseIds } from "../courses/courses.service.js";
import { filesDeps } from "../files/files.routes.js";
import { createRouter, defineRoute } from "../http/route.js";
import {
  type AchievementDeps,
  createAchievement,
  deleteMine,
  listForReview,
  listMine,
  mySummary,
  reviewOne,
  updateMine,
} from "./achievements.service.js";

const json = <T>(schema: T) => ({ content: { "application/json": { schema } } });

function actorOf(c: Context) {
  const actor = c.get("actor");
  if (!actor) throw new DomainError("Unauthenticated");
  return actor;
}

export function achievementRoutes(app: AppDeps): OpenAPIHono {
  const router = createRouter();
  const deps: AchievementDeps = {
    db: app.db,
    files: filesDeps(app),
    now: app.now ?? (() => new Date()),
  };

  /** Sin hospital, `decide` responde 403 o 409. Un id mal formado es 404. */
  const load = async (c: Context) => {
    const hospitalId = actorOf(c).membership?.hospitalId;
    if (!hospitalId) return {};
    const params = achievementIdSchema.safeParse({ id: c.req.param("id") });
    if (!params.success) return null;
    const found = await findAchievement(deps.db, hospitalId, params.data.id);
    return found && { hospitalId, ownerMembershipId: found.membershipId };
  };

  const reviewResource = async (c: Context) => {
    const resource = await load(c);
    const { hospitalId, ownerMembershipId } = resource ?? {};
    if (!hospitalId || !ownerMembershipId) return resource;
    if ((await findMemberStatus(deps.db, hospitalId, ownerMembershipId)) !== "active") return null;
    const today = madridToday(deps.now());
    return {
      hospitalId,
      ownerMembershipId,
      courseIds: await residentCourseIds(deps.db, hospitalId, ownerMembershipId, today),
    };
  };

  const self = { "x-audience": "self" } as const;
  const staff = { "x-audience": "staff" } as const;

  router.openapi(
    defineRoute({
      ...self,
      method: "get",
      path: "/achievements",
      auth: { action: "achievement.create" },
      request: { query: achievementYearSchema },
      responses: { 200: { description: "Mis logros", ...json(myAchievementsSchema) } },
    }),
    async (c) => c.json(await listMine(deps, actorOf(c), c.req.valid("query").year), 200),
  );

  router.openapi(
    defineRoute({
      ...self,
      method: "get",
      path: "/achievements/summary",
      auth: { action: "achievement.create" },
      responses: { 200: { description: "Resumen", ...json(achievementSummarySchema) } },
    }),
    async (c) => c.json(await mySummary(deps, actorOf(c)), 200),
  );

  router.openapi(
    defineRoute({
      ...self,
      method: "post",
      path: "/achievements",
      auth: { action: "achievement.create" },
      request: { body: json(achievementInputSchema) },
      responses: { 201: { description: "Creado", ...json(z.object({ id: z.uuid() })) } },
    }),
    async (c) => c.json(await createAchievement(deps, actorOf(c), c.req.valid("json")), 201),
  );

  router.openapi(
    defineRoute({
      ...self,
      method: "put",
      path: "/achievements/{id}",
      auth: { action: "achievement.create", resource: load },
      request: { params: achievementIdSchema, body: json(achievementInputSchema) },
      responses: { 204: { description: "Guardado" } },
    }),
    async (c) => {
      await updateMine(deps, actorOf(c), c.req.valid("param").id, c.req.valid("json"));
      return c.body(null, 204);
    },
  );

  router.openapi(
    defineRoute({
      ...self,
      method: "delete",
      path: "/achievements/{id}",
      auth: { action: "achievement.create", resource: load },
      request: { params: achievementIdSchema },
      responses: { 204: { description: "Borrado" } },
    }),
    async (c) => {
      await deleteMine(deps, actorOf(c), c.req.valid("param").id);
      return c.body(null, 204);
    },
  );

  router.openapi(
    defineRoute({
      ...staff,
      method: "get",
      path: "/achievements/review",
      auth: { action: "achievement.read" },
      request: { query: achievementYearSchema },
      responses: {
        200: { description: "Cola de validación", ...json(achievementReviewListSchema) },
      },
    }),
    async (c) => c.json(await listForReview(deps, actorOf(c), c.req.valid("query").year), 200),
  );

  router.openapi(
    defineRoute({
      ...staff,
      method: "post",
      path: "/achievements/{id}/review",
      auth: { action: "achievement.review", resource: reviewResource },
      request: { params: achievementIdSchema, body: json(reviewInputSchema) },
      responses: { 204: { description: "Revisado" } },
    }),
    async (c) => {
      await reviewOne(deps, actorOf(c), c.req.valid("param").id, c.req.valid("json"));
      return c.body(null, 204);
    },
  );

  return router;
}
