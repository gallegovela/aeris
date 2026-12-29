import { membership } from "@aeris/db";
import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { uniqueEmail, withAuth } from "./support/auth.js";

// Cubre: CA-AUT-04
describe("estados sin acceso", () => {
  it.each(["pending", "rejected", "suspended"] as const)(
    "con la membresía %s hay sesión y estado, pero no contenidos",
    async (status) => {
      await withAuth(async (h) => {
        const valme = await h.hospital("valme");
        const email = uniqueEmail(status);
        const { membershipId } = await h.addMember(valme.id, email);
        const cookie = await h.signIn(email);

        await h.db.update(membership).set({ status }).where(eq(membership.id, membershipId));

        const denied = await h.call("/api/test/module", { cookie });
        expect(denied.status).toBe(403);
        expect(denied.body?.error).toBe("ProfileNotActive");
        expect((await h.me(cookie)).membership).toMatchObject({ status });
      });
    },
  );

  it("una solicitud pendiente o rechazada también lo está al entrar de nuevo", async () => {
    await withAuth(async (h) => {
      const valme = await h.hospital("valme");
      const pending = uniqueEmail("pendiente");
      const rejected = uniqueEmail("rechazado");
      await h.addMember(valme.id, pending, { status: "pending" });
      await h.addMember(valme.id, rejected, { status: "rejected" });
      await h.invite(valme.id, rejected);

      for (const [email, status] of [
        [pending, "pending"],
        [rejected, "rejected"],
      ] as const) {
        const cookie = await h.signIn(email);
        expect((await h.call("/api/test/module", { cookie })).status).toBe(403);
        expect((await h.me(cookie)).membership).toMatchObject({ status });
      }
    });
  });
});
