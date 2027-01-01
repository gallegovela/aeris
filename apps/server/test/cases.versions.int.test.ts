// Cubre: CA-CAS-08
import { describe, expect, it } from "vitest";
import { withAuth } from "./support/auth.js";
import {
  casesSetup,
  casesSnapshot,
  createdCase,
  decide,
  decisions,
  residentCase,
  residentCaseOf,
  savedCase,
} from "./support/cases.js";

describe("casos clínicos: publicar no crea versión", () => {
  it("despublicar y volver a publicar conserva la decisión y la versión", async () => {
    await withAuth(async (h) => {
      const s = await casesSetup(h);
      const id = await createdCase(h, s.tutor, s.moduleId);
      expect((await decide(h, s.resident.cookie, id)).status).toBe(200);
      const [, versions] = await casesSnapshot(h);

      await savedCase(h, s.tutor, id, { published: false });
      expect((await residentCase(h, s.resident.cookie, id)).status).toBe(404);
      await savedCase(h, s.tutor, id, { published: true });

      expect((await casesSnapshot(h))[1]).toEqual(versions);
      const view = await residentCaseOf(h, s.resident.cookie, id);
      expect(view).toMatchObject({ version: 1, decision: { selected: "B" } });
      expect((await decide(h, s.resident.cookie, id)).status).toBe(409);
    });
  });

  it("guardar sin cambios no escribe nada y el caso sigue decidido", async () => {
    await withAuth(async (h) => {
      const s = await casesSetup(h);
      const id = await createdCase(h, s.tutor, s.moduleId);
      expect((await decide(h, s.resident.cookie, id)).status).toBe(200);
      const before = await casesSnapshot(h);
      const decided = await decisions(h);

      await savedCase(h, s.tutor, id);

      expect(await casesSnapshot(h)).toEqual(before);
      expect(await decisions(h)).toEqual(decided);
      expect((await residentCaseOf(h, s.resident.cookie, id)).decision?.selected).toBe("B");
    });
  });
});
