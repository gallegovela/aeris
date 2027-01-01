// Permisos de logros: residente, equipo docente y consulta de plataforma.
import { describe, expect, it } from "vitest";
import {
  achievementInput,
  achievementsSetup,
  createdAchievement,
  deleteAchievement,
  mineOf,
  postAchievement,
  putAchievement,
  queue,
  queueOf,
  returnal,
  review,
  signedMember,
  validation,
  withAchievements,
} from "./support/achievements.js";
import { platformOn } from "./support/questions.js";

describe("logros: acceso", () => {
  // Cubre: CA-LOG-05, CA-LOG-06
  it("permisos: el residente no valida ni alcanza lo de otro", async () => {
    await withAchievements(async (h) => {
      const s = await achievementsSetup(h);
      const { id, proofFileId } = await createdAchievement(h, s.resident.cookie);
      const other = await signedMember(h, s.hospital.id);
      const input = achievementInput(proofFileId);

      expect((await queue(h, s.resident.cookie)).status).toBe(403);
      expect((await review(h, s.resident.cookie, id, validation())).status).toBe(403);
      expect((await review(h, other.cookie, id, validation())).status).toBe(403);

      expect((await mineOf(h, other.cookie)).rows).toEqual([]);
      expect((await putAchievement(h, other.cookie, id, input)).status).toBe(404);
      expect((await deleteAchievement(h, other.cookie, id)).status).toBe(404);
      expect((await h.download(`/api/files/${proofFileId}`, other.cookie)).status).toBe(404);
      expect((await putAchievement(h, other.cookie, "no-es-uuid", input)).status).toBe(404);

      // El equipo docente no registra, edita ni borra.
      for (const cookie of [s.tutor, s.admin]) {
        expect((await h.call("/api/achievements", { cookie })).status).toBe(403);
        expect((await h.call("/api/achievements/summary", { cookie })).status).toBe(403);
        expect((await postAchievement(h, cookie, input)).status).toBe(403);
        expect((await putAchievement(h, cookie, id, input)).status).toBe(403);
        expect((await deleteAchievement(h, cookie, id)).status).toBe(403);
      }
      expect((await h.call("/api/achievements")).status).toBe(401);
      expect((await h.call("/api/achievements/review")).status).toBe(401);
      expect((await mineOf(h, s.resident.cookie)).rows).toMatchObject([
        { status: "pending", revision: 1 },
      ]);
    });
  });

  // Cubre: CA-LOG-15
  it("consulta de plataforma: lista y abre el justificante, pero no escribe", async () => {
    await withAchievements(async (h) => {
      const s = await achievementsSetup(h);
      const { id, proofFileId } = await createdAchievement(h, s.resident.cookie);
      const cookie = await platformOn(h, s.hospital.id);
      const input = achievementInput(proofFileId);

      const seen = await queueOf(h, cookie);
      const forAdmin = await queueOf(h, s.admin);
      expect(seen).toEqual({
        ...forAdmin,
        rows: forAdmin.rows.map((row) => ({ ...row, canReview: false })),
      });
      expect(forAdmin.rows.map((row) => row.canReview)).toEqual([true]);
      expect((await h.download(`/api/files/${proofFileId}`, cookie)).status).toBe(200);

      for (const response of [
        await review(h, cookie, id, validation()),
        await review(h, cookie, id, returnal()),
        await postAchievement(h, cookie, input),
        await putAchievement(h, cookie, id, input),
        await deleteAchievement(h, cookie, id),
      ]) {
        expect(response.status).toBe(403);
      }
      expect((await mineOf(h, s.resident.cookie)).rows).toMatchObject([
        { status: "pending", revision: 1 },
      ]);
    });
  });
});
