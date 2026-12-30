import { account, membership } from "@aeris/db";
import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { type Harness, uniqueEmail, withAuth } from "./support/auth.js";

const save = (h: Harness, cookie: string | undefined, body: unknown) =>
  h.call("/api/me/profile", { method: "PATCH", cookie, body });

const names = { firstName: "Otro", lastName: "Inventado" };

const aliasOf = async (h: Harness, membershipId: string) => {
  const [row] = await h.db.select().from(membership).where(eq(membership.id, membershipId));
  return row?.alias;
};

const storedNames = async (h: Harness, accountId: string) => {
  const [row] = await h.db.select().from(account).where(eq(account.id, accountId));
  return { firstName: row?.firstName, lastName: row?.lastName };
};

// Cubre: CA-PER-10
describe("mi perfil", () => {
  it("nombre y alias: se guardan", async () => {
    await withAuth(async (h) => {
      const valme = await h.hospital("valme");
      const email = uniqueEmail("perfil");
      const member = await h.addMember(valme.id, email);
      const cookie = await h.signIn(email);

      expect((await save(h, cookie, { ...names, alias: " Nuevo " })).status).toBe(204);

      const me = await h.me(cookie);
      expect(me.account).toEqual({ email, ...names });
      expect(me.membership?.alias).toBe("Nuevo");

      // Sin alias, el alias no cambia.
      expect((await save(h, cookie, { ...names, firstName: "Tercero" })).status).toBe(204);
      expect(await aliasOf(h, member.membershipId)).toBe("Nuevo");
    });
  });

  it("alias repetido: 409 y nada cambia", async () => {
    await withAuth(async (h) => {
      const valme = await h.hospital("valme");
      const email = uniqueEmail("perfil");
      await h.addMember(valme.id, uniqueEmail("otro"), { alias: "Ocupado" });
      const member = await h.addMember(valme.id, email, { alias: "Propio" });
      const cookie = await h.signIn(email);

      const response = await save(h, cookie, { ...names, alias: "OCUPADO" });

      expect(response.status).toBe(409);
      expect(response.body?.error).toBe("AliasTaken");
      expect(await aliasOf(h, member.membershipId)).toBe("Propio");
      expect(await storedNames(h, member.accountId)).toEqual({
        firstName: "Nombre",
        lastName: "Ficticio",
      });
    });
  });

  it("suspendido: con alias, 403 y nada cambia; solo nombre y apellidos, 204", async () => {
    await withAuth(async (h) => {
      const valme = await h.hospital("valme");
      const email = uniqueEmail("perfil");
      const member = await h.addMember(valme.id, email, { alias: "Propio", names: false });
      const cookie = await h.signIn(email);
      await h.db
        .update(membership)
        .set({ status: "suspended" })
        .where(eq(membership.id, member.membershipId));

      const withAlias = await save(h, cookie, { ...names, alias: "Nuevo" });
      expect(withAlias.status).toBe(403);
      expect(withAlias.body?.error).toBe("ProfileNotActive");
      expect(await storedNames(h, member.accountId)).toEqual({ firstName: null, lastName: null });
      expect(await aliasOf(h, member.membershipId)).toBe("Propio");

      expect((await save(h, cookie, names)).status).toBe(204);
      expect(await storedNames(h, member.accountId)).toEqual(names);
    });
  });

  it("exige sesión y no admite otros datos", async () => {
    await withAuth(async (h) => {
      const valme = await h.hospital("valme");
      const email = uniqueEmail("perfil");
      await h.addMember(valme.id, email);
      const cookie = await h.signIn(email);

      expect((await save(h, undefined, names)).status).toBe(401);
      for (const wrong of [
        { ...names, email: "otro@fixture.example" },
        { ...names, isAdmin: true },
        { firstName: "Otro" },
      ]) {
        expect((await save(h, cookie, wrong)).status).toBe(422);
      }
    });
  });
});
