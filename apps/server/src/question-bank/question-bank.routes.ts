// Rutas de `question-bank`. El recurso de permiso es el itinerario del módulo.
import { findModule, findQuestion } from "@aeris/db";
import {
  csvReportSchema,
  DomainError,
  moduleIdSchema,
  questionDetailSchema,
  questionIdSchema,
  questionInputSchema,
  questionListSchema,
  readScope,
} from "@aeris/shared";
import { type OpenAPIHono, z } from "@hono/zod-openapi";
import type { Context } from "hono";
import { bodyLimit } from "hono/body-limit";
import type { AppDeps } from "../app.js";
import { errorResponse } from "../http/errors.js";
import { createRouter, defineRoute } from "../http/route.js";
import { CSV_MAX_BYTES } from "./csv.js";
import {
  createQuestion,
  exportQuestions,
  getQuestion,
  importQuestions,
  listBank,
  type QuestionDeps,
  retireQuestion,
  templateCsv,
  updateQuestion,
} from "./question-bank.service.js";

/** Margen para las cabeceras y campos del `multipart`. */
const FORM_OVERHEAD_BYTES = 64 * 1024;

const json = <T>(schema: T) => ({ content: { "application/json": { schema } } });

const file = z
  .custom<File>((value) => value instanceof File)
  .openapi({ type: "string", format: "binary" });

function actorOf(c: Context) {
  const actor = c.get("actor");
  if (!actor) throw new DomainError("Unauthenticated");
  return actor;
}

function csv(c: Context, content: string, filename: string) {
  return c.body(content, 200, {
    "Content-Type": "text/csv; charset=utf-8",
    "Content-Disposition": `attachment; filename="${filename}"`,
    "Cache-Control": "private, no-store",
    "X-Content-Type-Options": "nosniff",
  });
}

export function questionBankRoutes(app: AppDeps): OpenAPIHono {
  const router = createRouter();
  const deps: QuestionDeps = { db: app.db, now: app.now ?? (() => new Date()) };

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
  const questionResource = (mode: Mode) => async (c: Context) => {
    const hospitalId = hospitalOf(c, mode);
    if (!hospitalId) return {};
    const params = questionIdSchema.safeParse({ id: c.req.param("id") });
    if (!params.success) return null;
    const found = await findQuestion(deps.db, hospitalId, params.data.id);
    return found && itineraryOf(hospitalId, found.moduleId);
  };

  const staff = { "x-audience": "staff" } as const;

  router.openapi(
    defineRoute({
      ...staff,
      method: "get",
      path: "/modules/{id}/questions",
      auth: { action: "question.read", resource: moduleResource("read") },
      request: { params: moduleIdSchema },
      responses: { 200: { description: "Banco del módulo", ...json(questionListSchema) } },
    }),
    async (c) => c.json(await listBank(deps, actorOf(c), c.req.valid("param").id), 200),
  );

  router.openapi(
    defineRoute({
      ...staff,
      method: "post",
      path: "/modules/{id}/questions",
      auth: { action: "question.write", resource: moduleResource("write") },
      request: { params: moduleIdSchema, body: json(questionInputSchema) },
      responses: { 201: { description: "Creada", ...json(z.object({ id: z.uuid() })) } },
    }),
    async (c) => {
      const { id } = c.req.valid("param");
      return c.json(await createQuestion(deps, actorOf(c), id, c.req.valid("json")), 201);
    },
  );

  // Antes que `/questions/{id}`.
  router.openapi(
    defineRoute({
      ...staff,
      method: "get",
      path: "/questions/csv-template",
      auth: { action: "question.read" },
      responses: { 200: { description: "Plantilla CSV" } },
    }),
    (c) => csv(c, templateCsv(), "plantilla-preguntas.csv"),
  );

  router.openapi(
    defineRoute({
      ...staff,
      method: "get",
      path: "/questions/{id}",
      auth: { action: "question.read", resource: questionResource("read") },
      request: { params: questionIdSchema },
      responses: { 200: { description: "Pregunta", ...json(questionDetailSchema) } },
    }),
    async (c) => c.json(await getQuestion(deps, actorOf(c), c.req.valid("param").id), 200),
  );

  router.openapi(
    defineRoute({
      ...staff,
      method: "put",
      path: "/questions/{id}",
      auth: { action: "question.write", resource: questionResource("write") },
      request: { params: questionIdSchema, body: json(questionInputSchema) },
      responses: { 204: { description: "Guardada" } },
    }),
    async (c) => {
      await updateQuestion(deps, actorOf(c), c.req.valid("param").id, c.req.valid("json"));
      return c.body(null, 204);
    },
  );

  router.openapi(
    defineRoute({
      ...staff,
      method: "delete",
      path: "/questions/{id}",
      auth: { action: "question.write", resource: questionResource("write") },
      request: { params: questionIdSchema },
      responses: { 204: { description: "Retirada" } },
    }),
    async (c) => {
      await retireQuestion(deps, actorOf(c), c.req.valid("param").id);
      return c.body(null, 204);
    },
  );

  router.openapi(
    defineRoute({
      ...staff,
      method: "post",
      path: "/modules/{id}/questions/import",
      auth: { action: "question.write", resource: moduleResource("write") },
      middleware: [
        bodyLimit({
          maxSize: CSV_MAX_BYTES + FORM_OVERHEAD_BYTES,
          onError: (c) => errorResponse(c, "CsvTooLarge"),
        }),
      ],
      request: {
        params: moduleIdSchema,
        body: { content: { "multipart/form-data": { schema: z.object({ file }) } } },
      },
      responses: { 200: { description: "Informe", ...json(csvReportSchema) } },
    }),
    async (c) => {
      const upload = c.req.valid("form").file;
      if (upload.size > CSV_MAX_BYTES) throw new DomainError("CsvTooLarge");
      const data = Buffer.from(await upload.arrayBuffer());
      return c.json(await importQuestions(deps, actorOf(c), c.req.valid("param").id, data), 200);
    },
  );

  router.openapi(
    defineRoute({
      ...staff,
      method: "get",
      path: "/modules/{id}/questions/export",
      auth: { action: "question.read", resource: moduleResource("read") },
      request: { params: moduleIdSchema },
      responses: { 200: { description: "CSV del banco" } },
    }),
    async (c) => {
      const { id } = c.req.valid("param");
      return csv(c, await exportQuestions(deps, actorOf(c), id), `preguntas-${id}.csv`);
    },
  );

  return router;
}
