// Cubre: CA-PRA-09, CA-PRA-24, CA-PRA-30
import { membership } from "@aeris/db";
import type { Attempt } from "@aeris/shared";
import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import {
  answer,
  attemptOf,
  attemptRows,
  createdAttempt,
  getAttempt,
  getSetup,
  historyOf,
  NO_ATTEMPTS,
  postAttempt,
  putSelection,
  submit,
} from "./support/attempts.js";
import { type Harness, withAuth } from "./support/auth.js";
import { publish, residentOf, unpublish } from "./support/modules.js";
import { platformOn } from "./support/questions.js";
import { studySetup } from "./support/study.js";

const setup = (h: Harness) => studySetup(h, 3, { simulationsAllowed: true });

/** Las tres operaciones sobre un intento: sus códigos de estado. */
async function onAttempt(h: Harness, cookie: string, target: Attempt): Promise<number[]> {
  const itemId = target.items[0]?.itemId ?? "";
  return [
    (await getAttempt(h, cookie, target.id)).status,
    (await putSelection(h, cookie, target.id, itemId, "B")).status,
    (await submit(h, cookie, target.id)).status,
  ];
}

const newAttempt = async (h: Harness, cookie: string, moduleId: string) => [
  (await getSetup(h, cookie, moduleId)).status,
  (await postAttempt(h, cookie, moduleId)).status,
];

describe("acceso a los simulacros", () => {
  it("intento ajeno: 404 para otro residente, el tutor y el administrador", async () => {
    await withAuth(async (h) => {
      const s = await setup(h);
      const open = await createdAttempt(h, s.resident.cookie, s.moduleId);
      await answer(h, s.resident.cookie, open, ["A"]);
      const before = await attemptRows(h);
      const other = await residentOf(h, s.hospital.id);

      for (const cookie of [other.cookie, s.tutor, s.admin]) {
        expect(await onAttempt(h, cookie, open)).toEqual([404, 404, 404]);
      }
      expect(await historyOf(h, other.cookie)).toEqual([]);
      expect(await attemptRows(h)).toEqual(before);
    });
  });

  it("docente que no es residente del módulo: no crea nada", async () => {
    await withAuth(async (h) => {
      const s = await setup(h);

      for (const cookie of [s.tutor, s.admin]) {
        expect(await newAttempt(h, cookie, s.moduleId)).toEqual([404, 404]);
      }
      expect(await attemptRows(h)).toEqual(NO_ATTEMPTS);
    });
  });

  it("plataforma sin membresía: 403 sin crear nada", async () => {
    await withAuth(async (h) => {
      const s = await setup(h);
      const open = await createdAttempt(h, s.resident.cookie, s.moduleId);
      const before = await attemptRows(h);
      const cookie = await platformOn(h, s.hospital.id);

      expect(await newAttempt(h, cookie, s.moduleId)).toEqual([403, 403]);
      expect(await onAttempt(h, cookie, open)).toEqual([403, 403, 403]);
      expect((await h.call("/api/attempts", { cookie })).status).toBe(403);
      expect(await attemptRows(h)).toEqual(before);
    });
  });

  it("suspendido: 403", async () => {
    await withAuth(async (h) => {
      const s = await setup(h);
      const { cookie, membershipId } = s.resident;
      const open = await createdAttempt(h, cookie, s.moduleId);
      await h.db
        .update(membership)
        .set({ status: "suspended" })
        .where(eq(membership.id, membershipId));

      expect(await newAttempt(h, cookie, s.moduleId)).toEqual([403, 403]);
      expect(await onAttempt(h, cookie, open)).toEqual([403, 403, 403]);
      expect((await h.call("/api/attempts", { cookie })).status).toBe(403);
    });
  });

  it("despublicado: no se muestran sus intentos y al publicar reaparecen", async () => {
    await withAuth(async (h) => {
      const s = await setup(h);
      const { cookie } = s.resident;
      const open = await createdAttempt(h, cookie, s.moduleId);
      await answer(h, cookie, open, ["A"]);
      expect((await unpublish(h, s.tutor, s.moduleId)).status).toBe(204);
      const before = await attemptRows(h);

      expect(await historyOf(h, cookie)).toEqual([]);
      expect(await onAttempt(h, cookie, open)).toEqual([404, 404, 404]);
      expect(await newAttempt(h, cookie, s.moduleId)).toEqual([404, 404]);
      expect(await attemptRows(h)).toEqual(before);

      expect((await publish(h, s.tutor, s.moduleId)).status).toBe(204);
      expect((await historyOf(h, cookie)).map((a) => a.id)).toEqual([open.id]);
      expect((await attemptOf(h, cookie, open.id)).items[0]?.selected).toBe("A");
    });
  });
});
