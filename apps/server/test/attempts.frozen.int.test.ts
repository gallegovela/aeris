// Cubre: CA-PRA-11, CA-PRA-22
import { question, questionVersion, studyModule } from "@aeris/db";
import type { Letter } from "@aeris/shared";
import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import {
  type AttemptDeps,
  createAttempt,
  getAttempt,
  saveSelection,
  submitAttempt,
} from "../src/practice/attempts.service.js";
import { answer, attemptConfig, attemptOf, createdAttempt, submitted } from "./support/attempts.js";
import { withAuth } from "./support/auth.js";
import { type Fixture, withFixture } from "./support/fixtures.js";
import { deleteQuestion, putQuestion, questionInput } from "./support/questions.js";
import { studySetup } from "./support/study.js";

const allow = (f: Fixture) =>
  f.db.update(studyModule).set({ simulationsAllowed: true }).where(eq(studyModule.id, f.moduleId));

/** Con el azar a cero, cada lista de n queda rotada una posición. */
const rotating = (f: Fixture): AttemptDeps => ({
  db: f.db,
  now: () => new Date(),
  randomInt: () => 0,
});

describe("instantánea del intento", () => {
  it("retirada y editada: la nota y la revisión no cambian", async () => {
    await withAuth(async (h) => {
      const s = await studySetup(h, 5, { simulationsAllowed: true });
      const { cookie } = s.resident;
      const open = await createdAttempt(h, cookie, s.moduleId, { count: 5 });
      await answer(h, cookie, open, ["A", "A", "A", "B", "B"]);
      const closed = await submitted(h, cookie, open.id);
      expect(closed.result).toEqual({ correct: 3, score: 6 });

      const [retired, edited] = await h.db
        .select({ id: question.id })
        .from(question)
        .where(eq(question.moduleId, s.moduleId));
      if (!retired || !edited) throw new Error("Faltan preguntas");
      expect((await deleteQuestion(h, s.tutor, retired.id)).status).toBe(204);
      const change = questionInput({ stem: "Enunciado nuevo", correct: "B" });
      expect((await putQuestion(h, s.tutor, edited.id, change)).status).toBe(204);

      expect(await attemptOf(h, cookie, open.id)).toEqual(closed);

      const fresh = await createdAttempt(h, cookie, s.moduleId, { count: 10 });
      expect(fresh.items).toHaveLength(4);
      expect(fresh.items.map((item) => item.stem)).toContain("Enunciado nuevo");
    });
  });

  it("una pregunta retirada con el intento abierto sigue en él y cuenta", async () => {
    await withAuth(async (h) => {
      const s = await studySetup(h, 2, { simulationsAllowed: true });
      const { cookie } = s.resident;
      const open = await createdAttempt(h, cookie, s.moduleId, { count: 2 });
      expect((await deleteQuestion(h, s.tutor, s.first.id)).status).toBe(204);

      await answer(h, cookie, open, ["A", "A"]);
      expect((await submitted(h, cookie, open.id)).result).toEqual({ correct: 2, score: 10 });
    });
  });

  it("mezcladas: corrige la opción elegida y la revisión muestra el orden del banco", async () => {
    await withFixture(async (f) => {
      await allow(f);
      const deps = rotating(f);
      const config = attemptConfig({ count: 4, shuffleOptions: true });
      const open = await createAttempt(deps, f.owner, f.moduleId, config);
      const letters = open.items[0]?.options.map((option) => option.letter);
      expect(letters).toEqual(["B", "C", "D", "A"]);
      expect(open.items[0]?.options.map((option) => option.text)).toEqual([
        "Opción 2",
        "Opción 3",
        "Opción 4",
        "Opción 1",
      ]);

      // La correcta (A) está en la última posición; la primera es la B del banco.
      const choices: Letter[] = ["A", "A", "A", "B"];
      for (const [index, choice] of choices.entries()) {
        const itemId = open.items[index]?.itemId ?? "";
        await saveSelection(deps, f.owner, open.id, itemId, choice);
      }
      const closed = await submitAttempt(deps, f.owner, open.id);
      expect(closed.result).toEqual({ correct: 3, score: 7.5 });
      for (const item of closed.items) {
        expect(item.options.map((option) => option.letter)).toEqual(["A", "B", "C", "D"]);
        expect(item.solution?.correct).toBe("A");
      }
      expect(closed.items.map((item) => item.selected)).toEqual(choices);
      expect(await getAttempt(deps, f.owner, open.id)).toEqual(closed);
    });
  });

  it("sin mezclar, las opciones van en el orden del banco y las preguntas al azar", async () => {
    await withFixture(async (f) => {
      await allow(f);
      const config = attemptConfig({ count: 4 });
      const open = await createAttempt(rotating(f), f.owner, f.moduleId, config);

      for (const item of open.items) {
        expect(item.options.map((option) => option.letter)).toEqual(["A", "B", "C", "D"]);
      }
      const versions = await f.db
        .select({ id: questionVersion.id })
        .from(questionVersion)
        .where(eq(questionVersion.hospitalId, f.hospitalId));
      expect(versions).toHaveLength(4);
      expect(open.items.map((item) => item.position)).toEqual([1, 2, 3, 4]);
    });
  });
});
