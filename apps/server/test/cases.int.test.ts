// Cubre: CA-CAS-01, CA-CAS-02, CA-CAS-03, CA-CAS-04, CA-CAS-09, CA-CAS-15
import { describe, expect, it } from "vitest";
import { withAuth } from "./support/auth.js";
import {
  casesSetup,
  createdCase,
  decide,
  decisions,
  residentCase,
  residentCaseOf,
  residentListOf,
  savedCase,
  staffDetailOf,
} from "./support/cases.js";

describe("casos clínicos: decisión del residente", () => {
  it("decide: guarda una decisión y devuelve la explicación y la referencia", async () => {
    await withAuth(async (h) => {
      const s = await casesSetup(h);
      const id = await createdCase(h, s.tutor, s.moduleId);
      expect((await residentListOf(h, s.resident.cookie, s.moduleId)).cases).toEqual([
        { id, title: "Caso ficticio", decided: false },
      ]);

      const response = await decide(h, s.resident.cookie, id);

      expect(response.status).toBe(200);
      const decision = {
        selected: "B",
        referenceOption: "A",
        explanation: "Explicación ficticia.",
      };
      expect(response.body).toMatchObject({ id, version: 1, decision });
      expect(await decisions(h)).toMatchObject([
        { membershipId: s.resident.membershipId, selected: "B" },
      ]);
      expect((await residentCaseOf(h, s.resident.cookie, id)).decision).toEqual(decision);
      expect((await residentListOf(h, s.resident.cookie, s.moduleId)).cases[0]?.decided).toBe(true);
    });
  });

  it("409: la segunda decisión se rechaza y se conserva la primera", async () => {
    await withAuth(async (h) => {
      const s = await casesSetup(h);
      const id = await createdCase(h, s.tutor, s.moduleId);
      expect((await decide(h, s.resident.cookie, id, 1, "B")).status).toBe(200);
      const before = await decisions(h);

      const again = await decide(h, s.resident.cookie, id, 1, "A");

      expect(again.status).toBe(409);
      expect(again.body?.error).toBe("AlreadyDecided");
      expect(await decisions(h)).toEqual(before);
    });
  });

  it("versión 2: se puede decidir de nuevo y se conserva la primera", async () => {
    await withAuth(async (h) => {
      const s = await casesSetup(h);
      const id = await createdCase(h, s.tutor, s.moduleId);
      expect((await decide(h, s.resident.cookie, id, 1)).status).toBe(200);

      await savedCase(h, s.tutor, id, { body: "Historia inventada y cambiada." });

      expect((await staffDetailOf(h, s.tutor, id)).version).toBe(2);
      const view = await residentCaseOf(h, s.resident.cookie, id);
      expect(view).toMatchObject({ version: 2, decision: null });
      expect((await residentListOf(h, s.resident.cookie, s.moduleId)).cases[0]?.decided).toBe(false);
      expect((await decide(h, s.resident.cookie, id, 2, "A")).status).toBe(200);
      expect(await decisions(h)).toHaveLength(2);
    });
  });

  it("borrador: 404 y fuera de la lista", async () => {
    await withAuth(async (h) => {
      const s = await casesSetup(h);
      const id = await createdCase(h, s.tutor, s.moduleId, { published: false });

      expect((await residentCase(h, s.resident.cookie, id)).status).toBe(404);
      expect((await decide(h, s.resident.cookie, id)).status).toBe(404);
      expect((await residentListOf(h, s.resident.cookie, s.moduleId)).cases).toEqual([]);
      expect(await decisions(h)).toEqual([]);
    });
  });

  it("sin solución: antes de decidir no salen la referencia ni la explicación", async () => {
    await withAuth(async (h) => {
      const s = await casesSetup(h);
      const id = await createdCase(h, s.tutor, s.moduleId);

      const view = await residentCaseOf(h, s.resident.cookie, id);

      expect(view.decision).toBeNull();
      const text = JSON.stringify(view);
      expect(text).not.toContain("referenceOption");
      expect(text).not.toContain("explanation");
      expect(text).not.toContain("Explicación ficticia.");
    });
  });

  it("caso cambiado: 409 y no se guarda ninguna decisión", async () => {
    await withAuth(async (h) => {
      const s = await casesSetup(h);
      const id = await createdCase(h, s.tutor, s.moduleId);
      const seen = await residentCaseOf(h, s.resident.cookie, id);
      await savedCase(h, s.tutor, id, { options: ["Otra 1", "Otra 2"] });

      const response = await decide(h, s.resident.cookie, id, seen.version);

      expect(response.status).toBe(409);
      expect(response.body?.error).toBe("CaseChanged");
      expect(await decisions(h)).toEqual([]);
    });
  });

  it("422: letra fuera de rango e id mal formado; docente que no es residente, 404", async () => {
    await withAuth(async (h) => {
      const s = await casesSetup(h);
      const id = await createdCase(h, s.tutor, s.moduleId);

      expect((await decide(h, s.resident.cookie, id, 1, "C")).status).toBe(422);
      expect((await residentCase(h, s.resident.cookie, "no-es-uuid")).status).toBe(422);
      for (const cookie of [s.tutor, s.admin]) {
        expect((await residentCase(h, cookie, id)).status).toBe(404);
        expect((await decide(h, cookie, id)).status).toBe(404);
      }
      expect(await decisions(h)).toEqual([]);
    });
  });
});
