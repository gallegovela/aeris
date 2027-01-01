// Rutas de la práctica: las del estudio guiado y, montadas aquí, las de simulacros.
// Todas `self` y sin recurso: quién puede practicar cada módulo lo decide el
// servicio con `moduleAccess`.
import {
  confirmInputSchema,
  confirmResultSchema,
  cursorInputSchema,
  DomainError,
  marksInputSchema,
  studyParamsSchema,
  studyQuestionParamsSchema,
  studyQuestionSchema,
  studyStateSchema,
} from "@aeris/shared";
import type { OpenAPIHono } from "@hono/zod-openapi";
import type { Context } from "hono";
import type { AppDeps } from "../app.js";
import { createRouter, defineRoute } from "../http/route.js";
import { attemptRoutes } from "./attempts.routes.js";
import {
  confirmAnswer,
  getStudyQuestion,
  getStudyState,
  setCursor,
  setMarks,
  type StudyDeps,
} from "./study.service.js";

const json = <T>(schema: T) => ({ content: { "application/json": { schema } } });

function actorOf(c: Context) {
  const actor = c.get("actor");
  if (!actor) throw new DomainError("Unauthenticated");
  return actor;
}

export function practiceRoutes(app: AppDeps): OpenAPIHono {
  const router = createRouter();
  const deps: StudyDeps = { db: app.db, now: app.now ?? (() => new Date()) };
  const study = { "x-audience": "self", auth: { action: "study.use" } } as const;

  router.openapi(
    defineRoute({
      ...study,
      method: "get",
      path: "/study/{moduleId}",
      request: { params: studyParamsSchema },
      responses: { 200: { description: "Mapa y avance", ...json(studyStateSchema) } },
    }),
    async (c) => {
      const { moduleId } = c.req.valid("param");
      return c.json(await getStudyState(deps, actorOf(c), moduleId), 200);
    },
  );

  router.openapi(
    defineRoute({
      ...study,
      method: "get",
      path: "/study/{moduleId}/questions/{questionId}",
      request: { params: studyQuestionParamsSchema },
      responses: { 200: { description: "Pregunta", ...json(studyQuestionSchema) } },
    }),
    async (c) => {
      const { moduleId, questionId } = c.req.valid("param");
      return c.json(await getStudyQuestion(deps, actorOf(c), moduleId, questionId), 200);
    },
  );

  router.openapi(
    defineRoute({
      ...study,
      method: "post",
      path: "/study/{moduleId}/questions/{questionId}/confirm",
      request: { params: studyQuestionParamsSchema, body: json(confirmInputSchema) },
      responses: { 200: { description: "Confirmada", ...json(confirmResultSchema) } },
    }),
    async (c) => {
      const { moduleId, questionId } = c.req.valid("param");
      const input = c.req.valid("json");
      return c.json(await confirmAnswer(deps, actorOf(c), moduleId, questionId, input), 200);
    },
  );

  router.openapi(
    defineRoute({
      ...study,
      method: "put",
      path: "/study/{moduleId}/cursor",
      request: { params: studyParamsSchema, body: json(cursorInputSchema) },
      responses: { 204: { description: "Guardado" } },
    }),
    async (c) => {
      const { moduleId } = c.req.valid("param");
      await setCursor(deps, actorOf(c), moduleId, c.req.valid("json").questionId);
      return c.body(null, 204);
    },
  );

  router.openapi(
    defineRoute({
      ...study,
      method: "put",
      path: "/study/{moduleId}/questions/{questionId}/marks",
      request: { params: studyQuestionParamsSchema, body: json(marksInputSchema) },
      responses: { 204: { description: "Guardadas" } },
    }),
    async (c) => {
      const { moduleId, questionId } = c.req.valid("param");
      await setMarks(deps, actorOf(c), moduleId, questionId, c.req.valid("json"));
      return c.body(null, 204);
    },
  );

  router.route("/", attemptRoutes(app));

  return router;
}
