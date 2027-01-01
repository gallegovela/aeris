// Registro, corrección y revisión de logros con sesiones reales.
import { describe, expect, it } from "vitest";
import {
  achievementInput,
  achievementsSetup,
  createdAchievement,
  deleteAchievement,
  mineOf,
  postAchievement,
  putAchievement,
  queueOf,
  returnal,
  review,
  signedMember,
  uploadedProof,
  validatedCounts,
  validation,
  withAchievements,
} from "./support/achievements.js";

describe("logros", () => {
  // Cubre: CA-LOG-01, CA-LOG-02, CA-LOG-03, CA-LOG-07
  it("ciclo de revisión: registrar, devolver, reenviar y validar una sola vez", async () => {
    await withAchievements(async (h) => {
      const s = await achievementsSetup(h);
      const { cookie } = s.resident;
      const { id, proofFileId } = await createdAchievement(h, cookie);

      expect((await mineOf(h, cookie)).rows).toMatchObject([
        { id, status: "pending", reviewComment: null, description: null, revision: 1 },
      ]);
      expect(await validatedCounts(h, s.hospital.id)).toEqual([]);

      const blank = await review(h, s.tutor, id, returnal(1, "   "));
      expect([blank.status, blank.body?.error]).toEqual([422, "CommentRequired"]);
      expect((await review(h, s.tutor, id, returnal(1))).status).toBe(204);
      expect((await mineOf(h, cookie)).rows).toMatchObject([
        { status: "returned", reviewComment: "Falta el certificado.", revision: 2 },
      ]);
      expect(await validatedCounts(h, s.hospital.id)).toEqual([]);
      // Un devuelto no se borra sin reenviarlo antes.
      const removal = await deleteAchievement(h, cookie, id);
      expect([removal.status, removal.body?.error]).toEqual([409, "NotEditable"]);

      const resent = achievementInput(proofFileId, { title: "Comunicación corregida" });
      expect((await putAchievement(h, cookie, id, resent)).status).toBe(204);
      expect((await mineOf(h, cookie)).rows).toMatchObject([
        { title: "Comunicación corregida", status: "pending", reviewComment: null, revision: 3 },
      ]);

      expect((await review(h, s.tutor, id, validation(3))).status).toBe(204);
      const counted = [{ membershipId: s.resident.membershipId, counts: { congress: 1 } }];
      expect(await validatedCounts(h, s.hospital.id)).toEqual(counted);

      for (const body of [validation(4), validation(3), returnal(4)]) {
        const again = await review(h, s.admin, id, body);
        expect([again.status, again.body?.error]).toEqual([409, "AlreadyReviewed"]);
      }
      for (const response of [
        await putAchievement(h, cookie, id, resent),
        await deleteAchievement(h, cookie, id),
      ]) {
        expect([response.status, response.body?.error]).toEqual([409, "NotEditable"]);
      }
      expect(await validatedCounts(h, s.hospital.id)).toEqual(counted);
      const summary = await h.call("/api/achievements/summary", { cookie });
      expect(summary.body).toEqual({ year: 2026, pending: 0, returned: 0, validated: 1 });
    });
  });

  // Cubre: CA-LOG-04
  it("años: cada logro validado cuenta en el año de su fecha de realización", async () => {
    await withAchievements(async (h) => {
      h.clock.now = new Date("2027-02-01T10:00:00Z");
      const s = await achievementsSetup(h);
      const { cookie } = s.resident;
      for (const doneOn of ["2026-12-31", "2027-01-01"]) {
        const { id } = await createdAchievement(h, cookie, { doneOn });
        expect((await review(h, s.tutor, id, validation())).status).toBe(204);
      }
      const counted = [{ membershipId: s.resident.membershipId, counts: { congress: 1 } }];

      expect(await validatedCounts(h, s.hospital.id, 2026)).toEqual(counted);
      expect(await validatedCounts(h, s.hospital.id, 2027)).toEqual(counted);

      const current = await mineOf(h, cookie);
      expect(current.year).toBe(2027);
      expect(current.years).toEqual([2027, 2026]);
      expect(current.rows.map((row) => row.doneOn)).toEqual(["2027-01-01"]);
      expect((await mineOf(h, cookie, 2026)).rows.map((row) => row.year)).toEqual([2026]);
    });
  });

  it("devueltos en otros años: se avisa en el listado propio", async () => {
    await withAchievements(async (h) => {
      const s = await achievementsSetup(h);
      const { cookie } = s.resident;
      const { id } = await createdAchievement(h, cookie, { doneOn: "2025-11-02" });
      expect((await review(h, s.tutor, id, returnal())).status).toBe(204);

      const list = await mineOf(h, cookie);

      expect(list.rows).toEqual([]);
      expect(list.returnedOtherYears).toEqual([{ year: 2025, count: 1 }]);
      expect((await mineOf(h, cookie, 2025)).returnedOtherYears).toEqual([]);
    });
  });

  // Cubre: CA-LOG-11
  it("contenido cambiado: no se valida lo que el revisor no ha visto", async () => {
    await withAchievements(async (h) => {
      const s = await achievementsSetup(h);
      const { cookie } = s.resident;
      const { id, proofFileId } = await createdAchievement(h, cookie);
      const [seen] = (await queueOf(h, s.tutor)).rows;
      expect(seen?.revision).toBe(1);

      const edited = achievementInput(proofFileId, { title: "Otro contenido" });
      expect((await putAchievement(h, cookie, id, edited)).status).toBe(204);

      for (const body of [validation(1), returnal(1)]) {
        const response = await review(h, s.tutor, id, body);
        expect([response.status, response.body?.error]).toEqual([409, "AchievementChanged"]);
      }
      expect((await mineOf(h, cookie)).rows).toMatchObject([{ status: "pending" }]);
      expect((await review(h, s.tutor, id, validation(2))).status).toBe(204);
    });
  });

  // Cubre: CA-LOG-13
  it("fecha futura: manda el día de Madrid", async () => {
    await withAchievements(async (h) => {
      const s = await achievementsSetup(h);
      const { cookie } = s.resident;
      const send = async (doneOn: string) =>
        postAchievement(h, cookie, achievementInput(await uploadedProof(h, cookie), { doneOn }));

      // 23:59 del día 15 en Madrid.
      h.clock.now = new Date("2026-06-15T21:59:00Z");
      const early = await send("2026-06-16");
      expect([early.status, early.body?.error]).toEqual([422, "FutureDate"]);
      expect((await send("2026-06-15")).status).toBe(201);

      // 00:01 del día 16.
      h.clock.now = new Date("2026-06-15T22:01:00Z");
      expect((await send("2026-06-16")).status).toBe(201);
    });
  });

  it("datos no válidos: 422 sin crear nada", async () => {
    await withAchievements(async (h) => {
      const s = await achievementsSetup(h);
      const { cookie } = s.resident;
      const proofFileId = await uploadedProof(h, cookie);

      for (const change of [
        { title: "  " },
        { category: "premio" },
        { doneOn: "1899-12-31" },
        { points: 3 },
      ]) {
        const response = await postAchievement(h, cookie, achievementInput(proofFileId, change));
        expect([response.status, response.body?.error]).toEqual([422, "ValidationError"]);
      }
      expect((await mineOf(h, cookie)).rows).toEqual([]);
      // Otro residente no ve nada de este.
      const other = await signedMember(h, s.hospital.id);
      expect((await mineOf(h, other.cookie)).rows).toEqual([]);
    });
  });
});
