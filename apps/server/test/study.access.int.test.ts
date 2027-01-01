// Cubre: CA-PRA-09, CA-PRA-13, CA-PRA-14
import { membership } from "@aeris/db";
import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { withAuth } from "./support/auth.js";
import {
  addQuestions,
  createdModule,
  publish,
  residentOf,
  unpublish,
} from "./support/modules.js";
import {
  allStatuses,
  confirmStudy,
  NOTHING,
  putCursor,
  putMarks,
  stateOf,
  studyOf,
  studyRows,
  studySetup,
} from "./support/study.js";

const all = (status: number) => Array.from({ length: 5 }, () => status);

describe("acceso al estudio", () => {
  it("módulo no asignado: 404", async () => {
    await withAuth(async (h) => {
      const s = await studySetup(h);
      const other = await residentOf(h, s.hospital.id, "R3");

      expect(await allStatuses(h, other.cookie, s.moduleId, s.first)).toEqual(all(404));
      expect(await studyRows(h)).toEqual(NOTHING);
    });
  });

  it("módulo en borrador: 404", async () => {
    await withAuth(async (h) => {
      const s = await studySetup(h);
      expect((await unpublish(h, s.tutor, s.moduleId)).status).toBe(204);

      expect(await allStatuses(h, s.resident.cookie, s.moduleId, s.first)).toEqual(all(404));
      expect(await studyRows(h)).toEqual(NOTHING);
    });
  });

  it("módulo de otro hospital: 404", async () => {
    await withAuth(async (h) => {
      const s = await studySetup(h);
      const hospital = await h.hospital("otro");
      const stranger = await residentOf(h, hospital.id);

      expect(await allStatuses(h, stranger.cookie, s.moduleId, s.first)).toEqual(all(404));
      expect(await studyRows(h)).toEqual(NOTHING);
    });
  });

  it("pregunta de otro módulo: 404", async () => {
    await withAuth(async (h) => {
      const s = await studySetup(h);
      const otherModule = await createdModule(h, s.tutor, s.itineraryId, {
        courseIds: [s.courses.R1],
      });
      await addQuestions(h, s.hospital.id, otherModule, 1);
      expect((await publish(h, s.tutor, otherModule)).status).toBe(204);

      // El módulo se puede estudiar: solo falla lo que apunta a la pregunta ajena.
      expect(await allStatuses(h, s.resident.cookie, otherModule, s.first)).toEqual([
        200, 404, 404, 404, 404,
      ]);
      expect(await studyRows(h)).toEqual(NOTHING);
    });
  });

  it("docente que no es residente del módulo: 404 sin escribir", async () => {
    await withAuth(async (h) => {
      const s = await studySetup(h);

      for (const cookie of [s.tutor, s.admin]) {
        expect(await allStatuses(h, cookie, s.moduleId, s.first)).toEqual(all(404));
      }
      expect(await studyRows(h)).toEqual(NOTHING);
    });
  });

  it("suspendido: 403", async () => {
    await withAuth(async (h) => {
      const s = await studySetup(h);
      await h.db
        .update(membership)
        .set({ status: "suspended" })
        .where(eq(membership.id, s.resident.membershipId));

      expect(await allStatuses(h, s.resident.cookie, s.moduleId, s.first)).toEqual(all(403));
      expect(await studyRows(h)).toEqual(NOTHING);
    });
  });

  it("solo lo propio: otro residente del módulo ve su estado vacío", async () => {
    await withAuth(async (h) => {
      const s = await studySetup(h);
      const { cookie } = s.resident;
      const other = await residentOf(h, s.hospital.id);
      const marks = { favorite: true, doubtful: true };
      expect((await confirmStudy(h, cookie, s.moduleId, s.first, "B")).status).toBe(200);
      expect((await putMarks(h, cookie, s.moduleId, s.second.id, marks)).status).toBe(204);
      expect((await putCursor(h, cookie, s.moduleId, s.third.id)).status).toBe(204);

      const state = await stateOf(h, other.cookie, s.moduleId);
      expect(state.progress).toEqual({ done: 0, total: 3 });
      expect(state.resumeQuestionId).toBe(s.first.id);
      expect(state.items.map((i) => [i.status, i.favorite, i.doubtful])).toEqual(
        Array.from({ length: 3 }, () => ["pending", false, false]),
      );
      expect((await studyOf(h, other.cookie, s.moduleId, s.first.id)).answer).toBeNull();
    });
  });
});
