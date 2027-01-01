// Cubre: CA-PRA-01, CA-PRA-02, CA-PRA-12, CA-PRA-15, CA-PRA-19
import { enrollment } from "@aeris/db";
import type { ConfirmResult } from "@aeris/shared";
import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { withAuth } from "./support/auth.js";
import { createdQuestion } from "./support/questions.js";
import {
  confirmStudy,
  getStudy,
  putCursor,
  putMarks,
  stateOf,
  studyOf,
  studyRows,
  studySetup,
} from "./support/study.js";

const resultOf = (response: { body: unknown }) => response.body as ConfirmResult;

describe("estudio guiado", () => {
  it("avanza una vez y conserva la primera respuesta", async () => {
    await withAuth(async (h) => {
      const s = await studySetup(h);
      const { cookie } = s.resident;

      const first = await confirmStudy(h, cookie, s.moduleId, s.first, "B");
      expect(first.status).toBe(200);
      expect(resultOf(first)).toMatchObject({
        alreadyConfirmed: false,
        progress: { done: 1, total: 3 },
        question: { answer: { selected: "B", correct: "A" } },
      });
      const rows = await studyRows(h);

      const again = await confirmStudy(h, cookie, s.moduleId, s.first, "A");
      expect(again.status).toBe(200);
      expect(resultOf(again)).toMatchObject({
        alreadyConfirmed: true,
        progress: { done: 1, total: 3 },
        question: { answer: { selected: "B" } },
      });
      expect(await studyRows(h)).toEqual(rows);

      const state = await stateOf(h, cookie, s.moduleId);
      expect(state.progress).toEqual({ done: 1, total: 3 });
      expect(state.items.map((i) => [i.position, i.status])).toEqual([
        [1, "ko"],
        [2, "pending"],
        [3, "pending"],
      ]);
    });
  });

  it("confirmaciones concurrentes: suman una y guardan una sola respuesta", async () => {
    await withAuth(async (h) => {
      const s = await studySetup(h);
      const { cookie } = s.resident;

      const replies = await Promise.all([
        confirmStudy(h, cookie, s.moduleId, s.first, "A"),
        confirmStudy(h, cookie, s.moduleId, s.first, "B"),
      ]);

      expect(replies.map((r) => r.status)).toEqual([200, 200]);
      const results = replies.map(resultOf);
      expect(results.map((r) => r.alreadyConfirmed).sort()).toEqual([false, true]);
      expect(results[0]?.question.answer).toEqual(results[1]?.question.answer);
      expect(results.map((r) => r.progress.done)).toEqual([1, 1]);
      const rows = await studyRows(h);
      expect(rows.confirmations).toHaveLength(1);
      expect(rows.answers).toHaveLength(1);
    });
  });

  it("cursor: al volver se abre la última vista", async () => {
    await withAuth(async (h) => {
      const s = await studySetup(h);
      const { cookie } = s.resident;
      const resume = async () => (await stateOf(h, cookie, s.moduleId)).resumeQuestionId;

      expect(await resume()).toBe(s.first.id);
      expect((await confirmStudy(h, cookie, s.moduleId, s.second)).status).toBe(200);
      expect(await resume()).toBe(s.second.id);
      expect((await putCursor(h, cookie, s.moduleId, s.third.id)).status).toBe(204);
      expect(await resume()).toBe(s.third.id);
    });
  });

  it("sin solución antes de confirmar", async () => {
    await withAuth(async (h) => {
      const s = await studySetup(h, 1);
      const { cookie } = s.resident;
      const id = await createdQuestion(h, s.tutor, s.moduleId, {
        explanation: "Comentario reservado.",
        reference: "Referencia reservada",
        sourceUrl: "https://example.org/fuente",
      });

      const response = await getStudy(h, cookie, s.moduleId, id);
      expect(response.status).toBe(200);
      expect(response.body).toMatchObject({ answer: null });
      const text = JSON.stringify(response.body);
      for (const secret of ["correct", "explanation", "reference", "sourceUrl", "reservad"]) {
        expect(text).not.toContain(secret);
      }

      const question = await studyOf(h, cookie, s.moduleId, id);
      const confirmed = await confirmStudy(h, cookie, s.moduleId, {
        id,
        versionId: question.versionId,
      });
      expect(resultOf(confirmed).question.answer).toEqual({
        selected: "A",
        correct: "A",
        explanation: "Comentario reservado.",
        reference: "Referencia reservada",
        sourceUrl: "https://example.org/fuente",
      });
    });
  });

  it("opción inexistente: 422 sin guardar nada", async () => {
    await withAuth(async (h) => {
      const s = await studySetup(h);
      for (const selected of ["C", "Z"]) {
        const response = await confirmStudy(h, s.resident.cookie, s.moduleId, s.first, selected);
        expect(response.status).toBe(422);
      }
      expect((await studyRows(h)).confirmations).toEqual([]);
    });
  });

  it("plazo vencido: la pendiente se guarda y cuenta, también tras cambiar de curso", async () => {
    await withAuth(async (h) => {
      const s = await studySetup(h, 3, { dueDate: "2026-01-31" });
      const { cookie, membershipId } = s.resident;

      const late = await confirmStudy(h, cookie, s.moduleId, s.first);
      expect(late.status).toBe(200);
      expect(resultOf(late).progress).toEqual({ done: 1, total: 3 });

      // Ya empezado, sigue pudiendo estudiarlo en un curso que no es destinatario.
      await h.db
        .update(enrollment)
        .set({ courseId: s.courses.R2 })
        .where(eq(enrollment.membershipId, membershipId));
      const after = await confirmStudy(h, cookie, s.moduleId, s.second);
      expect(after.status).toBe(200);
      expect(resultOf(after).progress).toEqual({ done: 2, total: 3 });
    });
  });

  it("marcas: se guardan, se sustituyen y vuelven en el estado", async () => {
    await withAuth(async (h) => {
      const s = await studySetup(h);
      const { cookie } = s.resident;
      const marks = async () =>
        (await stateOf(h, cookie, s.moduleId)).items.map((i) => [i.favorite, i.doubtful]);
      const save = async (favorite: boolean, doubtful: boolean) => {
        const marked = { favorite, doubtful };
        expect((await putMarks(h, cookie, s.moduleId, s.second.id, marked)).status).toBe(204);
      };

      await save(true, false);
      expect(await marks()).toEqual([
        [false, false],
        [true, false],
        [false, false],
      ]);
      await save(false, true);
      expect((await marks())[1]).toEqual([false, true]);
      await save(false, false);
      expect((await marks())[1]).toEqual([false, false]);
      expect((await studyRows(h)).marks).toHaveLength(1);
    });
  });
});
