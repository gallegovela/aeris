// Cubre: CA-PRA-03, CA-PRA-16, CA-PRA-20
import type { ConfirmResult } from "@aeris/shared";
import { describe, expect, it } from "vitest";
import { withAuth } from "./support/auth.js";
import { deleteQuestion, putQuestion, questionInput } from "./support/questions.js";
import {
  allStatuses,
  confirmStudy,
  NOTHING,
  stateOf,
  studyOf,
  studyRows,
  studySetup,
} from "./support/study.js";

const edited = questionInput({ stem: "Enunciado editado", correct: "B" });

describe("versiones y retiradas en el estudio", () => {
  it("versión confirmada: tras editar sigue contando y muestra lo confirmado", async () => {
    await withAuth(async (h) => {
      const s = await studySetup(h);
      const { cookie } = s.resident;
      expect((await confirmStudy(h, cookie, s.moduleId, s.first)).status).toBe(200);
      expect((await putQuestion(h, s.tutor, s.first.id, edited)).status).toBe(204);

      const state = await stateOf(h, cookie, s.moduleId);
      expect(state.progress).toEqual({ done: 1, total: 3 });
      expect(state.items[0]?.status).toBe("ok");

      const question = await studyOf(h, cookie, s.moduleId, s.first.id);
      expect(question.versionId).toBe(s.first.versionId);
      expect(question.stem).toBe("Pregunta ficticia");
      expect(question.answer).toMatchObject({ selected: "A", correct: "A" });

      // Repetir con la versión nueva devuelve lo guardado.
      const current = { id: s.first.id, versionId: "00000000-0000-7000-8000-000000000000" };
      const again = await confirmStudy(h, cookie, s.moduleId, current, "B");
      expect(again.status).toBe(200);
      expect(again.body as unknown as ConfirmResult).toMatchObject({
        alreadyConfirmed: true,
        question: { stem: "Pregunta ficticia", answer: { selected: "A", correct: "A" } },
      });
    });
  });

  it("409 al confirmar una versión anterior, sin guardar nada", async () => {
    await withAuth(async (h) => {
      const s = await studySetup(h);
      const { cookie } = s.resident;
      const loaded = await studyOf(h, cookie, s.moduleId, s.first.id);
      expect((await putQuestion(h, s.tutor, s.first.id, edited)).status).toBe(204);

      const stale = { id: s.first.id, versionId: loaded.versionId };
      const response = await confirmStudy(h, cookie, s.moduleId, stale, "B");
      expect(response.status).toBe(409);
      expect(response.body).toMatchObject({ error: "QuestionChanged" });
      expect(await studyRows(h)).toEqual(NOTHING);

      const reloaded = await studyOf(h, cookie, s.moduleId, s.first.id);
      expect(reloaded.stem).toBe("Enunciado editado");
      const fresh = { id: s.first.id, versionId: reloaded.versionId };
      const confirmed = await confirmStudy(h, cookie, s.moduleId, fresh, "B");
      expect(confirmed.status).toBe(200);
      expect(confirmed.body as unknown as ConfirmResult).toMatchObject({
        question: { answer: { selected: "B", correct: "B" } },
      });
    });
  });

  it("retirada: fuera del mapa y del total, y 404 al pedirla o confirmarla", async () => {
    await withAuth(async (h) => {
      const s = await studySetup(h);
      const { cookie } = s.resident;
      expect((await confirmStudy(h, cookie, s.moduleId, s.first)).status).toBe(200);
      for (const q of [s.first, s.second]) {
        expect((await deleteQuestion(h, s.tutor, q.id)).status).toBe(204);
      }
      const rows = await studyRows(h);

      const state = await stateOf(h, cookie, s.moduleId);
      expect(state.items.map((i) => [i.questionId, i.position])).toEqual([[s.third.id, 3]]);
      expect(state.progress).toEqual({ done: 0, total: 1 });
      expect(state.resumeQuestionId).toBe(s.third.id);

      // La confirmada y la pendiente: solo el estado del módulo responde.
      for (const q of [s.first, s.second]) {
        expect(await allStatuses(h, cookie, s.moduleId, q)).toEqual([200, 404, 404, 404, 404]);
      }
      expect(await studyRows(h)).toEqual(rows);
    });
  });
});
