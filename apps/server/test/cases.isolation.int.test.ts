// Cubre: CA-CAS-05
import { achievement, moduleCompletion, questionConfirmation } from "@aeris/db";
import { describe, expect, it } from "vitest";
import { type Harness, withAuth } from "./support/auth.js";
import { casesSetup, createdCase, decide } from "./support/cases.js";
import { catalogOf, confirm } from "./support/modules.js";

async function tracking(h: Harness, cookie: string) {
  return {
    confirmations: await h.db.select().from(questionConfirmation),
    completions: await h.db.select().from(moduleCompletion),
    achievements: await h.db.select().from(achievement),
    modules: (await catalogOf(h, cookie)).modules,
  };
}

describe("casos clínicos: sin efecto en el avance", () => {
  it("decidir no cambia confirmaciones, módulos completados, logros ni avance", async () => {
    await withAuth(async (h) => {
      const s = await casesSetup(h);
      const id = await createdCase(h, s.tutor, s.moduleId);
      // Con algo de avance previo, para que haya qué comparar.
      const [first] = s.questions;
      if (first) await confirm(h, s.hospital.id, s.resident.membershipId, first);
      const before = await tracking(h, s.resident.cookie);
      expect(before.modules[0]?.progress).toEqual({ done: 1, total: 2 });

      expect((await decide(h, s.resident.cookie, id)).status).toBe(200);

      expect(await tracking(h, s.resident.cookie)).toEqual(before);
    });
  });
});
