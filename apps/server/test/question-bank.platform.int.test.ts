// Cubre: CA-BNK-11
import { describe, expect, it } from "vitest";
import { withAuth } from "./support/auth.js";
import {
  bankOf,
  bankSetup,
  bankSnapshot,
  createdQuestion,
  deleteQuestion,
  exportCsv,
  importCsv,
  platformOn,
  postQuestion,
  putQuestion,
  questionInput,
  questionOf,
  template,
} from "./support/questions.js";

describe("banco de preguntas: consulta de plataforma", () => {
  it("lista, ve y exporta; no escribe nada", async () => {
    await withAuth(async (h) => {
      const s = await bankSetup(h);
      const id = await createdQuestion(h, s.tutor, s.moduleId);
      const cookie = await platformOn(h, s.hospital.id);

      const list = await bankOf(h, cookie, s.moduleId);
      expect(list.canEdit).toBe(false);
      expect(list.questions).toEqual((await bankOf(h, s.admin, s.moduleId)).questions);
      expect(await questionOf(h, cookie, id)).toEqual(await questionOf(h, s.admin, id));
      expect((await exportCsv(h, cookie, s.moduleId)).status).toBe(200);
      expect((await template(h, cookie)).status).toBe(200);

      const before = await bankSnapshot(h);
      const responses = [
        await postQuestion(h, cookie, s.moduleId, questionInput({ stem: "Otra" })),
        await putQuestion(h, cookie, id, questionInput({ stem: "Cambiada" })),
        await deleteQuestion(h, cookie, id),
        await importCsv(h, cookie, s.moduleId, "Tema\n"),
      ];
      expect(responses.map((r) => r.status)).toEqual([403, 403, 403, 403]);
      expect(await bankSnapshot(h)).toEqual(before);
    });
  });
});
