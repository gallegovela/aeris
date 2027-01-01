// Cubre: CA-PRA-26
import { studyModule, uuidv7 } from "@aeris/db";
import type { Actor } from "@aeris/shared";
import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { memberActor } from "./support/actors.js";
import { attemptConfig } from "./support/attempts.js";
import { filesApp } from "./support/files-app.js";
import { type Fixture, withFixture } from "./support/fixtures.js";

type Files = ReturnType<typeof filesApp>;

const send = (files: Files, who: string, method: string, path: string, body: unknown) =>
  files.app.request(path, {
    method,
    headers: { "x-test-actor": who, "content-type": "application/json" },
    body: JSON.stringify(body),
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
 * `resident2` crea un intento con la primera pregunta con imagen y después se le
 * quita; `other` ve el módulo igual, pero no tiene ese intento.
 */
async function frozenImage(fn: (f: Fixture, files: Files) => Promise<void>) {
  await withFixture(async (f) => {
    const other: Actor = memberActor({
      role: "resident",
      hospitalId: f.hospitalId,
      // Un uuid sin fila: la política consulta sus intentos.
      membershipId: uuidv7(),
      enrollments: [{ itineraryId: f.itineraryId, courseId: f.courseId, role: "resident" }],
    });
    const files = filesApp(f, { actors: { other } });
    const path = `/api/questions/${f.questions[0]?.id ?? ""}`;
    await f.db
      .update(studyModule)
      .set({ simulationsAllowed: true })
      .where(eq(studyModule.id, f.moduleId));

    const put = await send(files, "tutor", "PUT", path, questionBody(f.imageFileId));
    expect(put.status).toBe(204);
    const attempts = `/api/modules/${f.moduleId}/attempts`;
    const config = attemptConfig({ count: 4 });
    expect((await send(files, "resident2", "POST", attempts, config)).status).toBe(201);
    expect((await send(files, "tutor", "PUT", path, questionBody(null))).status).toBe(204);

    await fn(f, files);
  });
}

describe("imagen de la versión congelada en un intento", () => {
  it("200 para su titular; 404 para otro residente", async () => {
    await frozenImage(async (f, files) => {
      expect((await files.read("resident2", f.imageFileId)).status).toBe(200);
      expect((await files.read("other", f.imageFileId)).status).toBe(404);
    });
  });

  it("404 con el módulo en borrador", async () => {
    await frozenImage(async (f, files) => {
      await f.db.update(studyModule).set({ published: false }).where(eq(studyModule.id, f.moduleId));
      expect((await files.read("resident2", f.imageFileId)).status).toBe(404);
    });
  });
});
