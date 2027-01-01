// Cubre: CA-LOG-14, CA-LOG-18
import { membership } from "@aeris/db";
import {
  type AdminDashboard,
  adminDashboardSchema,
  type TutorDashboard,
  tutorDashboardSchema,
} from "@aeris/shared";
import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import {
  createdAchievement,
  queueOf,
  returnal,
  review,
  signedMember,
  validation,
  withAchievements,
} from "./support/achievements.js";
import type { Harness } from "./support/auth.js";
import { staffed } from "./support/courses.js";
import { platformOn } from "./support/questions.js";

async function figure(h: Harness, cookie: string, panel: "admin" | "tutor"): Promise<number> {
  const response = await h.call(`/api/dashboard/${panel}`, { cookie });
  expect(response.status).toBe(200);
  const schema = panel === "admin" ? adminDashboardSchema : tutorDashboardSchema;
  const body = schema.parse(response.body) as AdminDashboard | TutorDashboard;
  return body.achievementsToReview;
}

describe("logros en Inicio", () => {
  it("Logros por validar: todos los años; el tutor, solo sus cursos y no los propios", async () => {
    await withAchievements(async (h) => {
      const s = await staffed(h);
      const first = await signedMember(h, s.hospital.id);
      const third = await signedMember(h, s.hospital.id, { resident: "R3" });
      const both = await signedMember(h, s.hospital.id, { resident: "R4", tutor: ["R1"] });
      const suspended = await signedMember(h, s.hospital.id);
      expect([await figure(h, s.admin, "admin"), await figure(h, s.tutor, "tutor")]).toEqual([
        0, 0,
      ]);

      await createdAchievement(h, first.cookie, { doneOn: "2025-12-20" });
      await createdAchievement(h, first.cookie);
      await createdAchievement(h, third.cookie);
      await createdAchievement(h, both.cookie);
      await createdAchievement(h, suspended.cookie);
      // Ni validados ni devueltos cuentan.
      const validated = await createdAchievement(h, first.cookie);
      expect((await review(h, s.tutor, validated.id, validation())).status).toBe(204);
      const returned = await createdAchievement(h, first.cookie);
      expect((await review(h, s.tutor, returned.id, returnal())).status).toBe(204);
      await h.db
        .update(membership)
        .set({ status: "suspended" })
        .where(eq(membership.id, suspended.membershipId));

      // 2 de R1, 1 de R3 y 1 del tutor-residente.
      expect(await figure(h, s.admin, "admin")).toBe(4);
      // Sus cursos son R1 y R2.
      expect(await figure(h, s.tutor, "tutor")).toBe(2);
      // El propio no cuenta para su titular.
      expect(await figure(h, both.cookie, "tutor")).toBe(2);
      expect(await figure(h, await platformOn(h, s.hospital.id), "admin")).toBe(4);

      // El del año anterior se alcanza desde la validación.
      const current = await queueOf(h, s.tutor);
      expect(current.pendingOtherYears).toEqual([{ year: 2025, count: 1 }]);
      expect(current.years).toEqual([2026, 2025]);
      expect((await queueOf(h, s.tutor, 2025)).rows).toMatchObject([
        { doneOn: "2025-12-20", status: "pending" },
      ]);
    });
  });
});
