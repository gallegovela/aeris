// Cubre: CA-LOG-09
import { describe, expect, it } from "vitest";
import {
  createdAchievement,
  mineOf,
  queueOf,
  review,
  validatedCounts,
  validation,
  withAchievements,
} from "./support/achievements.js";
import { uniqueEmail } from "./support/auth.js";

describe("logros: dos hospitales", () => {
  it("lo registrado en A no aparece en B y el docente solo ve el alias", async () => {
    await withAchievements(async (h) => {
      const a = await h.hospital("valme");
      const b = await h.hospital("otro");
      const email = uniqueEmail("doble");
      await h.addMember(a.id, email, { resident: "R1", alias: "AliasEnA" });
      await h.addMember(b.id, email, { resident: "R1", alias: "AliasEnB" });
      const adminA = await h.signIn(a.adminEmails[0] ?? "");
      const adminB = await h.signIn(b.adminEmails[0] ?? "");
      const switchTo = async (cookie: string, hospitalId: string) => {
        const response = await h.call("/api/session/switch", {
          method: "POST",
          cookie,
          body: { hospitalId },
        });
        expect(response.status).toBe(204);
        return response.cookie || cookie;
      };
      const inA = await switchTo(await h.signIn(email), a.id);
      const { id, proofFileId } = await createdAchievement(h, inA);

      const forA = await queueOf(h, adminA);
      expect(forA.rows).toMatchObject([{ id, alias: "AliasEnA", courseNames: ["R1"] }]);
      const text = JSON.stringify(forA);
      for (const personal of [email, "Nombre", "Ficticio"]) expect(text).not.toContain(personal);

      expect((await queueOf(h, adminB)).rows).toEqual([]);
      expect((await review(h, adminB, id, validation())).status).toBe(404);
      expect((await h.download(`/api/files/${proofFileId}`, adminB)).status).toBe(404);

      const inB = await switchTo(inA, b.id);
      expect((await mineOf(h, inB)).rows).toEqual([]);
      expect(await validatedCounts(h, b.id)).toEqual([]);
    });
  });
});
