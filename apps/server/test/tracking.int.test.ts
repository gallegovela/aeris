// Avance y estado con sesiones reales. El reloj de partida es 2026-06-15.
import { questionConfirmation } from "@aeris/db";
import {
  type ProgressResponse,
  progressResponseSchema,
  type TrackingResponse,
  trackingResponseSchema,
} from "@aeris/shared";
import { and, eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { type Harness, withAuth } from "./support/auth.js";
import { staffed } from "./support/courses.js";
import {
  addQuestions,
  confirm,
  createdModule,
  publish,
  residentOf,
  retire,
} from "./support/modules.js";

// 150 días: el 15 de junio a la mitad.
const DATES = { startDate: "2026-04-01", dueDate: "2026-08-29" };

/** Módulo obligatorio y publicado para R1, con un residente. */
async function setup(h: Harness, size: number, dates: Record<string, string> = DATES) {
  const s = await staffed(h);
  const { itineraryId } = await h.courseNamed(s.hospital.id, "R1");
  const moduleId = await createdModule(h, s.tutor, itineraryId, {
    courseIds: [s.courses.R1],
    mandatory: true,
    ...dates,
  });
  const questions = await addQuestions(h, s.hospital.id, moduleId, size);
  expect((await publish(h, s.tutor, moduleId)).status).toBe(204);
  const resident = await residentOf(h, s.hospital.id);
  const confirmed = async (from: number, to: number) => {
    for (const q of questions.slice(from, to)) {
      await confirm(h, s.hospital.id, resident.membershipId, q);
    }
  };
  return { ...s, moduleId, questions, resident, confirmed };
}

/** El avance propio y la fila del tutor, que deben decir lo mismo. */
async function figures(h: Harness, s: Awaited<ReturnType<typeof setup>>) {
  // Sesiones nuevas: el reloj puede haber avanzado más que su vigencia.
  const mine = await h.call("/api/progress", { cookie: await h.signIn(s.resident.email) });
  const theirs = await h.call("/api/tracking", { cookie: await h.signIn(s.tutorEmail) });
  expect([mine.status, theirs.status]).toEqual([200, 200]);
  const progress = progressResponseSchema.parse(mine.body) as ProgressResponse;
  const tracking = trackingResponseSchema.parse(theirs.body) as TrackingResponse;
  expect(progress.rows).toHaveLength(1);
  expect(tracking.rows).toHaveLength(1);
  const [row] = progress.rows;
  const [tracked] = tracking.rows;
  const pick = (value: typeof row | typeof tracked) =>
    value && {
      done: value.done,
      total: value.total,
      percent: value.percent,
      state: value.state,
      missingForPace: value.missingForPace,
      missingToComplete: value.missingToComplete,
    };
  expect(pick(tracked)).toEqual(pick(row));
  return pick(row);
}

describe("avance", () => {
  // Cubre: CA-SEG-01, CA-SEG-02, CA-SEG-03
  it("escenario del cliente: 300 preguntas a mitad de plazo y tras el límite", async () => {
    await withAuth(async (h) => {
      const s = await setup(h, 300);
      await s.confirmed(0, 120);
      expect(await figures(h, s)).toMatchObject({
        done: 120,
        total: 300,
        percent: 40,
        state: "behind",
        missingForPace: 30,
      });

      // Revisar: confirmar lo ya confirmado no suma.
      await s.confirmed(0, 30);
      expect(await figures(h, s)).toMatchObject({ done: 120 });

      await s.confirmed(120, 150);
      expect(await figures(h, s)).toMatchObject({ done: 150, percent: 50, state: "on_track" });

      h.clock.now = new Date("2026-08-30T10:00:00Z");
      await s.confirmed(150, 275);
      expect(await figures(h, s)).toMatchObject({ done: 275, state: "overdue" });
      await s.confirmed(275, 300);
      expect(await figures(h, s)).toMatchObject({ done: 300, percent: 100, state: "completed" });
    });
  }, 120_000);

  // Cubre: CA-SEG-03
  it("medianoche de Madrid: a las 23:30 UTC ya es el día siguiente", async () => {
    await withAuth(async (h) => {
      const s = await setup(h, 4, { startDate: "2026-06-01", dueDate: "2026-06-15" });
      h.clock.now = new Date("2026-06-15T21:30:00Z");
      expect(await figures(h, s)).toMatchObject({ state: "behind" });
      h.clock.now = new Date("2026-06-15T23:30:00Z");
      expect(await figures(h, s)).toMatchObject({ state: "overdue" });
    });
  });

  // Cubre: CA-SEG-09, CA-SEG-10
  it("retiradas: salen del total y de las hechas, y la confirmación se conserva", async () => {
    await withAuth(async (h) => {
      const s = await setup(h, 300);
      await s.confirmed(0, 150);
      const [confirmed] = s.questions;
      const pending = s.questions[299];
      if (!confirmed || !pending) throw new Error("Faltan preguntas");

      await retire(h, confirmed.id);
      expect(await figures(h, s)).toMatchObject({ done: 149, total: 299 });
      const kept = await h.db
        .select({ id: questionConfirmation.id })
        .from(questionConfirmation)
        .where(
          and(
            eq(questionConfirmation.membershipId, s.resident.membershipId),
            eq(questionConfirmation.questionId, confirmed.id),
          ),
        );
      expect(kept).toHaveLength(1);

      await retire(h, pending.id);
      expect(await figures(h, s)).toMatchObject({ done: 149, total: 298 });
    });
  }, 120_000);
});
