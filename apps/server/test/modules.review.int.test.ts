// Cubre: CA-MOD-05, CA-MOD-13
import { enrollment } from "@aeris/db";
import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { type Harness, withAuth } from "./support/auth.js";
import { staffed } from "./support/courses.js";
import {
  addQuestions,
  catalogOf,
  confirm,
  createdModule,
  detail,
  detailOf,
  publish,
  residentOf,
} from "./support/modules.js";

/** Publicado para R1, con dos preguntas. */
async function scenario(h: Harness, change: Record<string, unknown> = {}) {
  const s = await staffed(h);
  const { itineraryId } = await h.courseNamed(s.hospital.id, "R1");
  const id = await createdModule(h, s.tutor, itineraryId, {
    courseIds: [s.courses.R1],
    ...change,
  });
  const [first, second] = await addQuestions(h, s.hospital.id, id, 2);
  if (!first || !second) throw new Error("Faltan preguntas");
  expect((await publish(h, s.tutor, id)).status).toBe(204);
  return { ...s, id, first, second };
}

const moveToR2 = (h: Harness, membershipId: string, courseId: string) =>
  h.db.update(enrollment).set({ courseId }).where(eq(enrollment.membershipId, membershipId));

describe("módulos: repaso", () => {
  it("tras el plazo sigue viendo la ficha y su avance", async () => {
    await withAuth(async (h) => {
      const s = await scenario(h, { startDate: "2026-01-01", dueDate: "2026-02-01" });
      const resident = await residentOf(h, s.hospital.id);
      await confirm(h, s.hospital.id, resident.membershipId, s.first);

      expect(await detailOf(h, resident.cookie, s.id)).toMatchObject({
        progress: { done: 1, total: 2 },
        overdue: true,
        residents: null,
      });
    });
  });

  it("cambio de curso: sigue accediendo a lo que empezó", async () => {
    await withAuth(async (h) => {
      const s = await scenario(h);
      const resident = await residentOf(h, s.hospital.id);
      await confirm(h, s.hospital.id, resident.membershipId, s.first);

      await moveToR2(h, resident.membershipId, s.courses.R2);

      expect((await detailOf(h, resident.cookie, s.id)).progress).toEqual({ done: 1, total: 2 });
      expect((await catalogOf(h, resident.cookie)).modules).toHaveLength(1);
    });
  });

  it("sin empezar, con cambio de curso, no accede", async () => {
    await withAuth(async (h) => {
      const s = await scenario(h);
      const resident = await residentOf(h, s.hospital.id);
      expect((await detail(h, resident.cookie, s.id)).status).toBe(200);

      await moveToR2(h, resident.membershipId, s.courses.R2);

      expect((await detail(h, resident.cookie, s.id)).status).toBe(404);
      expect((await catalogOf(h, resident.cookie)).modules).toEqual([]);
    });
  });

  it("fuera de plazo: solo quien no completó pasado el día límite", async () => {
    await withAuth(async (h) => {
      // 23:00 en Madrid del día límite.
      h.clock.now = new Date("2026-06-15T21:00:00Z");
      const s = await scenario(h, { dueDate: "2026-06-15" });
      const pending = await residentOf(h, s.hospital.id);
      const completed = await residentOf(h, s.hospital.id);
      await confirm(h, s.hospital.id, completed.membershipId, s.first);
      await confirm(h, s.hospital.id, completed.membershipId, s.second);

      const overdue = async (cookie: string) => {
        const [card] = (await catalogOf(h, cookie)).modules;
        const module = await detailOf(h, cookie, s.id);
        expect(module.overdue).toBe(card?.overdue);
        return module.overdue;
      };

      expect(await overdue(pending.cookie)).toBe(false);

      // 00:30 en Madrid del día siguiente.
      h.clock.now = new Date("2026-06-15T22:30:00Z");

      expect(await overdue(pending.cookie)).toBe(true);
      expect(await overdue(completed.cookie)).toBe(false);
      expect(await overdue(s.tutor)).toBe(false);
    });
  });
});
