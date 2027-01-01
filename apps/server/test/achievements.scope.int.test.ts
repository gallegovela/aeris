// Alcance de la cola de validación.
import { membership } from "@aeris/db";
import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import {
  achievementsSetup,
  createdAchievement,
  queueOf,
  review,
  signedMember,
  validation,
  withAchievements,
} from "./support/achievements.js";

describe("logros: alcance", () => {
  // Cubre: CA-LOG-10
  it("alcance del tutor: solo sus cursos y nunca lo propio", async () => {
    await withAchievements(async (h) => {
      const s = await achievementsSetup(h);
      const mine = await createdAchievement(h, s.resident.cookie);
      const third = await signedMember(h, s.hospital.id, { resident: "R3" });
      const outside = await createdAchievement(h, third.cookie);
      // Tutor de R1 que es, a la vez, residente de R3.
      const both = await signedMember(h, s.hospital.id, { resident: "R3", tutor: ["R1"] });
      const own = await createdAchievement(h, both.cookie);
      const ids = async (cookie: string) =>
        (await queueOf(h, cookie)).rows.map((row) => row.id).sort();

      expect(await ids(s.tutor)).toEqual([mine.id]);
      expect((await review(h, s.tutor, outside.id, validation())).status).toBe(404);
      expect((await review(h, s.tutor, own.id, validation())).status).toBe(404);
      expect((await h.download(`/api/files/${outside.proofFileId}`, s.tutor)).status).toBe(404);

      expect(await ids(both.cookie)).toEqual([mine.id]);
      expect((await review(h, both.cookie, own.id, validation())).status).toBe(403);

      expect(await ids(s.admin)).toEqual([mine.id, outside.id, own.id].sort());
      expect((await review(h, both.cookie, mine.id, validation())).status).toBe(204);
    });
  });

  // Cubre: CA-LOG-17
  it("suspendido: no sale, no cuenta y no se revisa", async () => {
    await withAchievements(async (h) => {
      const s = await achievementsSetup(h);
      const { id } = await createdAchievement(h, s.resident.cookie);
      await createdAchievement(h, s.resident.cookie, { doneOn: "2025-05-05" });
      await h.db
        .update(membership)
        .set({ status: "suspended" })
        .where(eq(membership.id, s.resident.membershipId));

      for (const cookie of [s.admin, s.tutor]) {
        const list = await queueOf(h, cookie);
        expect(list.rows).toEqual([]);
        expect(list.counts).toEqual({ all: 0, pending: 0, validated: 0, returned: 0 });
        expect(list.pendingOtherYears).toEqual([]);
        expect((await review(h, cookie, id, validation())).status).toBe(404);
      }
    });
  });
});
