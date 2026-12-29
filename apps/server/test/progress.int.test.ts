import { moduleProgress, questionConfirmation, recordConfirmation } from "@aeris/db";
import { and, eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { type Fixture, withFixture } from "./support/fixtures.js";

const now = new Date("2026-12-31T23:30:00Z");

function inputFor(f: Fixture, index: number) {
  const question = f.questions[index];
  if (!question) throw new Error("Falta la pregunta");
  return {
    hospitalId: f.hospitalId,
    membershipId: f.otherResidentMembershipId,
    questionId: question.id,
    versionId: question.versionId,
    now,
  };
}

const rows = (f: Fixture, questionId: string) =>
  f.db
    .select()
    .from(questionConfirmation)
    .where(
      and(
        eq(questionConfirmation.membershipId, f.otherResidentMembershipId),
        eq(questionConfirmation.questionId, questionId),
      ),
    );

const progress = (f: Fixture) =>
  moduleProgress(f.db, {
    hospitalId: f.hospitalId,
    membershipId: f.otherResidentMembershipId,
    moduleId: f.moduleId,
  });

// Cubre: CA-REG-04
describe("una confirmación por pregunta", () => {
  it("dos confirmaciones seguidas cuentan una vez", async () => {
    await withFixture(async (f) => {
      const input = inputFor(f, 0);
      expect(await progress(f)).toEqual({ done: 0, total: 4 });

      const first = await recordConfirmation(f.db, input);
      const second = await recordConfirmation(f.db, input);

      expect(first.created).toBe(true);
      expect(second).toEqual({ confirmationId: first.confirmationId, created: false });
      const stored = await rows(f, input.questionId);
      expect(stored).toHaveLength(1);
      // Año natural de Madrid, no de UTC.
      expect(stored[0]?.confirmedYear).toBe(2027);
      expect(await progress(f)).toEqual({ done: 1, total: 4 });
    });
  });

  it("dos confirmaciones simultáneas cuentan una vez", async () => {
    await withFixture(async (f) => {
      for (let index = 0; index < 4; index += 1) {
        const input = inputFor(f, index);
        let arrived = 0;
        let release = () => {};
        const both = new Promise<void>((resolve) => {
          release = resolve;
        });
        const confirm = () =>
          f.db.transaction(async (tx) => {
            arrived += 1;
            if (arrived === 2) release();
            await both;
            return recordConfirmation(tx, input);
          });

        const results = await Promise.all([confirm(), confirm()]);

        expect(results.filter((result) => result.created)).toHaveLength(1);
        expect(results[0]?.confirmationId).toBe(results[1]?.confirmationId);
        expect(await rows(f, input.questionId)).toHaveLength(1);
        expect((await progress(f)).done).toBe(index + 1);
      }
    });
  });
});
