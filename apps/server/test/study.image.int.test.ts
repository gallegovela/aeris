// Cubre: CA-PRA-18
import { question, studyModule, uuidv7 } from "@aeris/db";
import type { Actor, StudyQuestion } from "@aeris/shared";
import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { memberActor } from "./support/actors.js";
import { filesApp } from "./support/files-app.js";
import { type Fixture, withFixture } from "./support/fixtures.js";

type Files = ReturnType<typeof filesApp>;

const send = (files: Files, who: string, method: string, path: string, body?: unknown) =>
  files.app.request(path, {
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

/**
 * `resident2` confirma la primera pregunta con imagen y después se le quita;
 * `other` ve el módulo igual, pero no la ha confirmado.
 */
async function confirmedImage(fn: (f: Fixture, files: Files, id: string) => Promise<void>) {
  await withFixture(async (f) => {
    const other: Actor = memberActor({
      role: "resident",
      hospitalId: f.hospitalId,
      // Un uuid sin fila: la política consulta sus confirmaciones.
      membershipId: uuidv7(),
      enrollments: [{ itineraryId: f.itineraryId, courseId: f.courseId, role: "resident" }],
    });
    const files = filesApp(f, { actors: { other } });
    const id = f.questions[0]?.id ?? "";
    const path = `/api/questions/${id}`;
    const study = `/api/study/${f.moduleId}/questions/${id}`;

    const put = await send(files, "tutor", "PUT", path, questionBody(f.imageFileId));
    expect(put.status).toBe(204);
    const loaded = (await (await send(files, "resident2", "GET", study)).json()) as StudyQuestion;
    const confirmed = await send(files, "resident2", "POST", `${study}/confirm`, {
      selected: "A",
      versionId: loaded.versionId,
    });
    expect(confirmed.status).toBe(200);
    expect((await send(files, "tutor", "PUT", path, questionBody(null))).status).toBe(204);

    await fn(f, files, id);
  });
}

describe("imagen de la versión confirmada", () => {
  it("200 para quien la confirmó; 404 para quien no", async () => {
    await confirmedImage(async (f, files) => {
      expect((await files.read("resident2", f.imageFileId)).status).toBe(200);
      expect((await files.read("other", f.imageFileId)).status).toBe(404);
    });
  });

  it("404 con el módulo en borrador", async () => {
    await confirmedImage(async (f, files) => {
      await f.db.update(studyModule).set({ published: false }).where(eq(studyModule.id, f.moduleId));
      expect((await files.read("resident2", f.imageFileId)).status).toBe(404);
    });
  });

  it("404 con la pregunta retirada", async () => {
    await confirmedImage(async (f, files, id) => {
      await f.db.update(question).set({ retiredAt: new Date() }).where(eq(question.id, id));
      expect((await files.read("resident2", f.imageFileId)).status).toBe(404);
    });
  });
});
