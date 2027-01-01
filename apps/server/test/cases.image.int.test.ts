// Cubre: CA-CAS-13
import { clinicalCase, insertFile, studyModule, uuidv7 } from "@aeris/db";
import type { Actor } from "@aeris/shared";
import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { memberActor } from "./support/actors.js";
import { filesApp } from "./support/files-app.js";
import { type Fixture, withFixture } from "./support/fixtures.js";

type App = ReturnType<typeof filesApp>;

const caseBody = (imageFileId: string | null) => ({
  title: "Caso ficticio",
  body: "Historia inventada.",
  options: ["Decisión 1", "Decisión 2"],
  referenceOption: "A",
  explanation: "Comentario ficticio.",
  imageFileId,
  published: true,
});

const put = async (files: App, f: Fixture, imageFileId: string | null) => {
  const response = await files.app.request(`/api/cases/${f.caseId}`, {
    method: "PUT",
    headers: { "x-test-actor": "tutor", "content-type": "application/json" },
    body: JSON.stringify(caseBody(imageFileId)),
  });
  expect(response.status).toBe(204);
};

/** El caso de la fixture con una imagen de caso en su versión actual. */
async function withImage(fn: (f: Fixture, files: App, imageId: string) => Promise<void>) {
  await withFixture(async (f) => {
    const other: Actor = memberActor({
      role: "resident",
      hospitalId: f.hospitalId,
      // Un uuid sin fila: no tiene el módulo asignado ni empezado.
      membershipId: uuidv7(),
      enrollments: [{ itineraryId: f.itineraryId, courseId: f.otherCourseId, role: "resident" }],
    });
    const files = filesApp(f, { actors: { other } });
    const imageId = uuidv7();
    const storageKey = `${f.hospitalId}/${imageId}`;
    await f.storage.put(storageKey, f.image, "image/png");
    await insertFile(f.db, {
      id: imageId,
      hospitalId: f.hospitalId,
      ownerMembershipId: f.adminMembershipIds[0] ?? "",
      purpose: "case_image",
      mime: "image/png",
      bytes: f.image.length,
      storageKey,
      encrypted: false,
    });
    await put(files, f, imageId);
    await fn(f, files, imageId);
  });
}

describe("imagen de caso para el residente", () => {
  it("200 publicado y visible; 404 si no está asignado", async () => {
    await withImage(async (_f, files, imageId) => {
      expect((await files.read("resident2", imageId)).status).toBe(200);
      expect((await files.read("other", imageId)).status).toBe(404);
    });
  });

  it("404 con el caso en borrador o el módulo sin publicar", async () => {
    await withImage(async (f, files, imageId) => {
      const publish = (published: boolean) =>
        f.db.update(clinicalCase).set({ published }).where(eq(clinicalCase.id, f.caseId));
      await publish(false);
      expect((await files.read("resident2", imageId)).status).toBe(404);
      expect((await files.read("tutor", imageId)).status).toBe(200);

      await publish(true);
      await f.db.update(studyModule).set({ published: false }).where(eq(studyModule.id, f.moduleId));
      expect((await files.read("resident2", imageId)).status).toBe(404);
    });
  });

  it("404 si la imagen solo está en una versión anterior", async () => {
    await withImage(async (f, files, imageId) => {
      await put(files, f, null);
      expect((await files.read("resident2", imageId)).status).toBe(404);
      expect((await files.read("tutor", imageId)).status).toBe(200);
    });
  });
});
