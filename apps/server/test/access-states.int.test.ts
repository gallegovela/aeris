import { membership } from "@aeris/db";
import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { uniqueEmail, withAuth } from "./support/auth.js";

// Cubre: CA-AUT-04
describe("estados sin acceso", () => {
  it("con la membresía suspendida hay sesión y estado, pero no contenidos", async () => {
    await withAuth(async (h) => {
      const valme = await h.hospital("valme");
      const email = uniqueEmail("suspendido");
      const { membershipId } = await h.addMember(valme.id, email);
      const cookie = await h.signIn(email);

      await h.db
        .update(membership)
        .set({ status: "suspended" })
        .where(eq(membership.id, membershipId));

      const denied = await h.call("/api/test/module", { cookie });
      expect(denied.status).toBe(403);
      expect(denied.body?.error).toBe("ProfileNotActive");
      expect((await h.me(cookie)).membership).toMatchObject({ status: "suspended" });
    });
  });

  it("un invitado sin membresía tiene sesión, pero no contenidos", async () => {
    await withAuth(async (h) => {
      const valme = await h.hospital("valme");
      const email = uniqueEmail("invitado");
      await h.invite(valme.id, email);
      const cookie = await h.signIn(email);

      expect((await h.call("/api/test/module", { cookie })).status).toBe(403);
      expect(await h.me(cookie)).toMatchObject({ membership: null, memberships: [] });
    });
  });
});
