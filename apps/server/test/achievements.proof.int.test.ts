// Cubre: CA-LOG-12
import { describe, expect, it } from "vitest";
import { createMemoryStorage } from "../src/files/storage.js";
import {
  achievementInput,
  achievementsSetup,
  createdAchievement,
  deleteAchievement,
  mineOf,
  postAchievement,
  putAchievement,
  signedMember,
  uploadedProof,
  withAchievements,
} from "./support/achievements.js";
import type { Harness } from "./support/auth.js";

const read = async (h: Harness, cookie: string, id: string) =>
  (await h.download(`/api/files/${id}`, cookie)).status;

describe("logros: justificante", () => {
  it("justificante: es de un solo logro y solo de quien lo subió", async () => {
    await withAchievements(async (h) => {
      const s = await achievementsSetup(h);
      const { cookie } = s.resident;
      const first = await createdAchievement(h, cookie);
      const second = await createdAchievement(h, cookie);

      for (const response of [
        await postAchievement(h, cookie, achievementInput(first.proofFileId)),
        await putAchievement(h, cookie, second.id, achievementInput(first.proofFileId)),
      ]) {
        expect([response.status, response.body?.error]).toEqual([409, "ProofAlreadyUsed"]);
      }
      expect(await read(h, cookie, second.proofFileId)).toBe(200);

      const other = await signedMember(h, s.hospital.id);
      const free = await uploadedProof(h, cookie);
      expect((await postAchievement(h, other.cookie, achievementInput(free))).status).toBe(404);
      expect((await mineOf(h, other.cookie)).rows).toEqual([]);
    });
  });

  it("justificante: dos peticiones a la vez dan un 201 y un 409", async () => {
    await withAchievements(async (h) => {
      const s = await achievementsSetup(h);
      const { cookie } = s.resident;
      const body = achievementInput(await uploadedProof(h, cookie));

      const responses = await Promise.all([
        postAchievement(h, cookie, body),
        postAchievement(h, cookie, body),
      ]);

      expect(responses.map((r) => r.status).sort()).toEqual([201, 409]);
      expect((await mineOf(h, cookie)).rows).toHaveLength(1);
    });
  });

  it("justificante: al borrar o sustituir, el anterior deja de leerse", async () => {
    await withAchievements(async (h) => {
      const s = await achievementsSetup(h);
      const { cookie } = s.resident;
      const { id, proofFileId } = await createdAchievement(h, cookie);
      const next = await uploadedProof(h, cookie);

      expect((await putAchievement(h, cookie, id, achievementInput(next))).status).toBe(204);
      for (const who of [cookie, s.admin]) {
        expect(await read(h, who, proofFileId)).toBe(404);
        expect(await read(h, who, next)).toBe(200);
      }

      expect((await deleteAchievement(h, cookie, id)).status).toBe(204);
      expect(await read(h, cookie, next)).toBe(404);
      expect((await mineOf(h, cookie)).rows).toEqual([]);
    });
  });

  it("justificante: si el almacén falla al borrarlo, la petición responde bien", async () => {
    const storage = createMemoryStorage();
    const failing = {
      ...storage,
      put: storage.put.bind(storage),
      get: storage.get.bind(storage),
      remove: async () => {
        throw new Error("Almacén caído");
      },
    };
    await withAchievements(async (h) => {
      const s = await achievementsSetup(h);
      const { cookie } = s.resident;
      const { id, proofFileId } = await createdAchievement(h, cookie);

      expect((await deleteAchievement(h, cookie, id)).status).toBe(204);
      expect(await read(h, cookie, proofFileId)).toBe(404);
    }, failing);
  });
});
