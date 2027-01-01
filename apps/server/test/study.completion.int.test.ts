// Cubre: CA-PRA-17
import { describe, expect, it } from "vitest";
import { withAuth } from "./support/auth.js";
import { createdQuestion } from "./support/questions.js";
import { confirmStudy, studyRows, studySetup } from "./support/study.js";

describe("módulo completado", () => {
  it("una vez: al confirmar la última, y repetir no cambia la fecha", async () => {
    await withAuth(async (h) => {
      const s = await studySetup(h, 2);
      const { cookie, membershipId } = s.resident;
      const completions = async () => (await studyRows(h)).completions;

      await confirmStudy(h, cookie, s.moduleId, s.first);
      expect(await completions()).toEqual([]);
      await confirmStudy(h, cookie, s.moduleId, s.second, "B");
      const done = [
        {
          hospitalId: s.hospital.id,
          membershipId,
          moduleId: s.moduleId,
          completedAt: h.clock.now,
        },
      ];
      expect(await completions()).toEqual(done);

      h.clock.now = new Date(h.clock.now.getTime() + 60_000);
      expect((await confirmStudy(h, cookie, s.moduleId, s.second)).status).toBe(200);
      expect(await completions()).toEqual(done);

      // Se conserva aunque después se añadan preguntas (RF-PRA-17).
      await createdQuestion(h, s.tutor, s.moduleId);
      expect(await completions()).toEqual(done);
    });
  });

  it("a la vez: las dos últimas dejan una sola marca", async () => {
    await withAuth(async (h) => {
      const s = await studySetup(h, 2);
      const { cookie } = s.resident;

      const replies = await Promise.all([
        confirmStudy(h, cookie, s.moduleId, s.first),
        confirmStudy(h, cookie, s.moduleId, s.second),
      ]);

      expect(replies.map((r) => r.status)).toEqual([200, 200]);
      expect((await studyRows(h)).completions).toHaveLength(1);
    });
  });
});
