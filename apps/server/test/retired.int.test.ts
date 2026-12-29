import {
  getVersionKeys,
  moduleProgress,
  question,
  questionConfirmation,
  questionVersion,
  uuidv7,
} from "@aeris/db";
import { gradeAttempt } from "@aeris/shared";
import { and, count, eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { createModule, type Fixture, type FixtureQuestion, withFixture } from "./support/fixtures.js";

const retire = (f: Fixture, id: string) =>
  f.db.update(question).set({ retiredAt: new Date() }).where(eq(question.id, id));

const confirmations = async (f: Fixture, membershipId: string) => {
  const [row] = await f.db
    .select({ value: count() })
    .from(questionConfirmation)
    .where(
      and(
        eq(questionConfirmation.hospitalId, f.hospitalId),
        eq(questionConfirmation.membershipId, membershipId),
      ),
    );
  return row?.value;
};

describe("preguntas retiradas", () => {
  // Cubre: CA-REG-12
  it("225/300 con una confirmada retirada queda en 224/299 y la conserva", async () => {
    await withFixture(async (f) => {
      const membershipId = f.otherResidentMembershipId;
      const { moduleId, questions } = await createModule(f.db, f.hospitalId, 300);
      await f.db.insert(questionConfirmation).values(
        questions.slice(0, 225).map((q) => ({
          id: uuidv7(),
          hospitalId: f.hospitalId,
          membershipId,
          questionId: q.id,
          versionId: q.versionId,
          confirmedAt: new Date("2026-01-10T10:00:00Z"),
          confirmedYear: 2026,
        })),
      );
      const progress = () =>
        moduleProgress(f.db, { hospitalId: f.hospitalId, membershipId, moduleId });
      expect(await progress()).toEqual({ done: 225, total: 300 });

      await retire(f, questions[0]?.id ?? "");

      expect(await progress()).toEqual({ done: 224, total: 299 });
      expect(await confirmations(f, membershipId)).toBe(225);
    });
  });

  // Cubre: CA-REG-13
  it("la nota sobre las versiones usadas no cambia al retirar o editar", async () => {
    await withFixture(async (f) => {
      const [first, second] = f.questions as [FixtureQuestion, FixtureQuestion];
      const answers = f.questions.map((q) => ({ versionId: q.versionId, selected: "A" }));
      const grade = async () => {
        const keys = await getVersionKeys(
          f.db,
          f.hospitalId,
          answers.map((answer) => answer.versionId),
        );
        return gradeAttempt(
          answers.map((answer) => ({
            correct: keys.get(answer.versionId) ?? "",
            selected: answer.selected,
          })),
        );
      };
      const before = await grade();
      expect(before).toEqual({ correct: 4, total: 4, score: 10 });

      await retire(f, first.id);
      const versionId = uuidv7();
      await f.db.insert(questionVersion).values({
        id: versionId,
        hospitalId: f.hospitalId,
        questionId: second.id,
        version: 2,
        stem: "Pregunta ficticia editada",
        options: ["Opción 1", "Opción 2"],
        correct: "B",
        explanation: "Comentario ficticio.",
      });
      await f.db
        .update(question)
        .set({ currentVersionId: versionId })
        .where(eq(question.id, second.id));

      expect(await grade()).toEqual(before);
    });
  });
});
