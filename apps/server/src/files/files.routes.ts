import {
  DomainError,
  fileRefSchema,
  IMAGE_INPUT_MAX_BYTES,
  imagePurposeSchema,
  PROOF_MAX_BYTES,
} from "@aeris/shared";
import { type OpenAPIHono, z } from "@hono/zod-openapi";
import type { Context } from "hono";
import { bodyLimit } from "hono/body-limit";
import type { AppDeps } from "../app.js";
import { errorResponse } from "../http/errors.js";
import { createRouter, defineRoute } from "../http/route.js";
import { type FilesDeps, readFile, uploadImage, uploadProof } from "./files.service.js";
import { IMAGE_READ_POLICIES } from "./read-policies.js";
import { UNAVAILABLE_STORAGE } from "./storage.js";

/** Margen para las cabeceras y campos del `multipart`. */
const FORM_OVERHEAD_BYTES = 64 * 1024;

const limit = (maxBytes: number) =>
  bodyLimit({
    maxSize: maxBytes + FORM_OVERHEAD_BYTES,
    onError: (c) => errorResponse(c, "TooLarge"),
  });

const file = z
  .custom<File>((value) => value instanceof File)
  .openapi({ type: "string", format: "binary" });

const form = <T extends z.ZodType>(schema: T) => ({
  content: { "multipart/form-data": { schema } },
});

const created = {
  201: {
    description: "Fichero guardado",
    content: { "application/json": { schema: fileRefSchema } },
  },
};

function actorOf(c: Context) {
  const actor = c.get("actor");
  if (!actor) throw new DomainError("Unauthenticated");
  return actor;
}

const bytesOf = async (upload: File) => Buffer.from(await upload.arrayBuffer());

/** También para las piezas que enlazan o borran ficheros. */
export function filesDeps(app: AppDeps): FilesDeps {
  return {
    db: app.db,
    storage: app.files?.storage ?? UNAVAILABLE_STORAGE,
    encryptionKey: app.files?.encryptionKey ?? null,
    imageReadPolicies: app.files?.imageReadPolicies ?? IMAGE_READ_POLICIES,
    now: app.now ?? (() => new Date()),
  };
}

export function fileRoutes(app: AppDeps): OpenAPIHono {
  const router = createRouter();
  const deps = filesDeps(app);

  router.openapi(
    defineRoute({
      method: "post",
      path: "/files/images",
      auth: { action: "image.upload" },
      "x-audience": "staff",
      middleware: [limit(IMAGE_INPUT_MAX_BYTES)],
      request: { body: form(z.object({ file, purpose: imagePurposeSchema })) },
      responses: created,
    }),
    async (c) => {
      const body = c.req.valid("form");
      const data = await bytesOf(body.file);
      return c.json(await uploadImage(deps, actorOf(c), body.purpose, data), 201);
    },
  );

  router.openapi(
    defineRoute({
      method: "post",
      path: "/files/proofs",
      auth: { action: "achievement.create" },
      "x-audience": "self",
      middleware: [limit(PROOF_MAX_BYTES)],
      request: { body: form(z.object({ file })) },
      responses: created,
    }),
    async (c) => {
      const data = await bytesOf(c.req.valid("form").file);
      return c.json(await uploadProof(deps, actorOf(c), data), 201);
    },
  );

  router.openapi(
    defineRoute({
      method: "get",
      path: "/files/{id}",
      auth: { action: "file.read" },
      "x-audience": "staff",
      request: { params: z.object({ id: z.uuid() }) },
      responses: { 200: { description: "Contenido del fichero" } },
    }),
    async (c) => {
      const { data, mime } = await readFile(deps, actorOf(c), c.req.valid("param").id);
      return c.body(new Uint8Array(data), 200, {
        "Content-Type": mime,
        "Content-Length": String(data.length),
        "Content-Disposition": "inline",
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      });
    },
  );

  return router;
}
