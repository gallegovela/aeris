// Cubre: CA-PRA-08
import { describe, expect, it } from "vitest";
import { answer, createdAttempt, submitted } from "./support/attempts.js";
import { withAuth } from "./support/auth.js";
import {
  confirmStudy,
  putCursor,
  putMarks,
  stateOf,
  studyRows,
  studySetup,
} from "./support/study.js";

describe("los simulacros no tocan el estudio", () => {
  it("entregar no cambia confirmaciones, avance, marcas, cursor ni completado", async () => {
    await withAuth(async (h) => {
      const s = await studySetup(h, 3, { simulationsAllowed: true });
      const { cookie } = s.resident;
      expect((await confirmStudy(h, cookie, s.moduleId, s.first, "B")).status).toBe(200);
      const marks = { favorite: true, doubtful: false };
      expect((await putMarks(h, cookie, s.moduleId, s.second.id, marks)).status).toBe(204);
      expect((await putCursor(h, cookie, s.moduleId, s.third.id)).status).toBe(204);
      const rows = await studyRows(h);
      const state = await stateOf(h, cookie, s.moduleId);

      // Tres simulacros que aciertan todas, incluidas las pendientes del estudio.
      for (let n = 0; n < 3; n += 1) {
        const open = await createdAttempt(h, cookie, s.moduleId);
        await answer(h, cookie, open, ["A", "A", "A"]);
        expect((await submitted(h, cookie, open.id)).result).toEqual({ correct: 3, score: 10 });
      }

      expect(await studyRows(h)).toEqual(rows);
      expect(rows.completions).toEqual([]);
      expect(await stateOf(h, cookie, s.moduleId)).toEqual(state);
    });
  });
});
