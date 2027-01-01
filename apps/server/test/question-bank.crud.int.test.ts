// Cubre: CA-BNK-01, CA-BNK-12
import { describe, expect, it } from "vitest";
import { withAuth } from "./support/auth.js";
import { catalogOf, detailOf } from "./support/modules.js";
import {
  addImageFile,
  bankOf,
  bankSetup,
  bankSnapshot,
  createdQuestion,
  exportCsv,
  postQuestion,
  putQuestion,
  questionInput,
  questionOf,
  template,
} from "./support/questions.js";

describe("banco de preguntas: alta y lectura", () => {
  it("crea con su versión 1 y número correlativo", async () => {
    await withAuth(async (h) => {
      const s = await bankSetup(h, { syllabus: "Apendicitis\nColecistitis" });
      const first = await createdQuestion(h, s.tutor, s.moduleId, {
        topic: " Apendicitis ",
        reference: "Referencia ficticia",
        sourceUrl: "https://example.org/fuente",
        imageUrl: "https://example.org/imagen.png",
      });
      await createdQuestion(h, s.admin, s.moduleId, { stem: "Segunda" });

      const list = await bankOf(h, s.tutor, s.moduleId);
      expect(list.canEdit).toBe(true);
      expect(list.module).toMatchObject({
        published: false,
        topics: ["Apendicitis", "Colecistitis"],
      });
      expect(list.questions).toMatchObject([
        { id: first, position: 1, topic: "Apendicitis", version: 1, hasImage: true },
        { position: 2, stem: "Segunda", hasImage: false },
      ]);
      expect(await questionOf(h, s.tutor, first)).toMatchObject({
        moduleId: s.moduleId,
        correct: "A",
        options: ["Opción 1", "Opción 2"],
        reference: "Referencia ficticia",
        imageFileId: null,
        imageUrl: "https://example.org/imagen.png",
      });
      expect((await detailOf(h, s.tutor, s.moduleId)).questionCount).toBe(2);
      expect((await catalogOf(h, s.tutor)).modules[0]).toMatchObject({
        questionCount: 2,
        canReadBank: true,
      });
    });
  });

  it("422 con datos no válidos y nada se guarda", async () => {
    await withAuth(async (h) => {
      const s = await bankSetup(h);
      const imageFileId = await addImageFile(h, s.hospital.id, s.tutorMember.membershipId);
      const id = await createdQuestion(h, s.tutor, s.moduleId);
      const before = await bankSnapshot(h);

      for (const change of [
        { options: ["Única"] },
        { explanation: "" },
        { options: ["Igual", "Igual"] },
        { imageFileId, imageUrl: "https://example.org/a.png" },
      ]) {
        for (const response of [
          await postQuestion(h, s.tutor, s.moduleId, questionInput(change)),
          await putQuestion(h, s.tutor, id, questionInput(change)),
        ]) {
          expect(response.status).toBe(422);
          expect(response.body).toMatchObject({ error: "ValidationError" });
        }
      }
      expect(await bankSnapshot(h)).toEqual(before);
    });
  });

  it("una imagen que no es de pregunta del hospital es 404", async () => {
    await withAuth(async (h) => {
      const s = await bankSetup(h);
      const caseImage = await addImageFile(
        h,
        s.hospital.id,
        s.tutorMember.membershipId,
        "case_image",
      );
      const response = await postQuestion(
        h,
        s.tutor,
        s.moduleId,
        questionInput({ imageFileId: caseImage }),
      );
      expect(response.status).toBe(404);
      expect((await bankOf(h, s.tutor, s.moduleId)).questions).toEqual([]);
    });
  });

  it("la lectura no guarda confirmaciones ni respuestas", async () => {
    await withAuth(async (h) => {
      const s = await bankSetup(h);
      const id = await createdQuestion(h, s.tutor, s.moduleId);
      const before = await bankSnapshot(h);

      await bankOf(h, s.tutor, s.moduleId);
      await questionOf(h, s.tutor, id);
      expect((await exportCsv(h, s.tutor, s.moduleId)).status).toBe(200);
      const file = await template(h, s.tutor);
      expect(file.headers.get("content-disposition")).toBe(
        'attachment; filename="plantilla-preguntas.csv"',
      );
      expect(file.headers.get("content-type")).toBe("text/csv; charset=utf-8");

      expect(await bankSnapshot(h)).toEqual(before);
    });
  });
});
