// Cubre: CA-BNK-13
import { question, studyModule, uuidv7 } from "@aeris/db";
import type { Actor } from "@aeris/shared";
import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { memberActor } from "./support/actors.js";
import { filesApp } from "./support/files-app.js";
import { type Fixture, withFixture } from "./support/fixtures.js";

type App = ReturnType<typeof filesApp>["app"];

const send = (app: App, who: string, method: string, path: string, body?: unknown) =>
  app.request(path, {
    method,
    headers: { "x-test-actor": who, ...(body ? { "content-type": "application/json" } : {}) },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });

const questionBody = (imageFileId: string | null) => ({
  topic: "Tema ficticio",
  stem: "Pregunta ficticia",
  options: ["Opción 1", "Opción 2"],
  correct: "A",
  explanation: "Comentario ficticio.",
  reference: "",
  sourceUrl: null,
  imageFileId,
  imageUrl: null,
});

/** La primera pregunta de la fixture, con la imagen en su versión actual. */
async function withImage(fn: (f: Fixture, files: ReturnType<typeof filesApp>) => Promise<void>) {
  await withFixture(async (f) => {
    const other: Actor = memberActor({
      role: "resident",
      hospitalId: f.hospitalId,
      // Un uuid sin fila: la política consulta sus confirmaciones.
      membershipId: uuidv7(),
      enrollments: [{ itineraryId: f.itineraryId, courseId: f.otherCourseId, role: "resident" }],
    });
    const files = filesApp(f, { actors: { other } });
    const path = `/api/questions/${f.questions[0]?.id}`;
    const put = await send(files.app, "tutor", "PUT", path, questionBody(f.imageFileId));
    expect(put.status).toBe(204);
    await fn(f, files);
  });
}

describe("imagen de pregunta para el residente", () => {
  it("200 publicado y asignado; 404 si no está asignado o está en borrador", async () => {
    await withImage(async (f, files) => {
      expect((await files.read("resident2", f.imageFileId)).status).toBe(200);
      expect((await files.read("other", f.imageFileId)).status).toBe(404);

      await f.db.update(studyModule).set({ published: false }).where(eq(studyModule.id, f.moduleId));
      expect((await files.read("resident2", f.imageFileId)).status).toBe(404);
    });
  });

  it("404 con la pregunta retirada", async () => {
    await withImage(async (f, files) => {
      await f.db
        .update(question)
        .set({ retiredAt: new Date() })
        .where(eq(question.id, f.questions[0]?.id ?? ""));
      expect((await files.read("resident2", f.imageFileId)).status).toBe(404);
    });
  });

  it("404 si la imagen solo está en una versión anterior", async () => {
    await withImage(async (f, files) => {
      const path = `/api/questions/${f.questions[0]?.id}`;
      const put = await send(files.app, "tutor", "PUT", path, questionBody(null));
      expect(put.status).toBe(204);
      expect((await files.read("resident2", f.imageFileId)).status).toBe(404);
      expect((await files.read("tutor", f.imageFileId)).status).toBe(200);
    });
  });
});
