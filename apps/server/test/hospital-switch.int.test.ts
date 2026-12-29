import { membership, revokeHospitalAccess, session } from "@aeris/db";
import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { type Harness, uniqueEmail, withAuth } from "./support/auth.js";

async function twoHospitals(h: Harness) {
  const a = await h.hospital("a");
  const b = await h.hospital("b");
  const email = uniqueEmail("multi");
  const inA = await h.addMember(a.id, email);
  const inB = await h.addMember(b.id, email);
  return { a, b, email, inA, inB };
}

const switchTo = (h: Harness, cookie: string, hospitalId: string) =>
  h.call("/api/session/switch", { method: "POST", cookie, body: { hospitalId } });

describe("hospital activo", () => {
  // Cubre: CA-AUT-08
  it("con dos hospitales la sesión nace sin hospital y se elige", async () => {
    await withAuth(async (h) => {
      const { a, email } = await twoHospitals(h);
      const cookie = await h.signIn(email);

      expect((await h.me(cookie)).membership).toBeNull();
      expect((await h.me(cookie)).memberships).toHaveLength(2);
      const blocked = await h.call("/api/test/module", { cookie });
      expect(blocked.status).toBe(409);
      expect(blocked.body?.error).toBe("NoActiveHospital");

      const switched = await switchTo(h, cookie, a.id);
      expect(switched.status).toBe(204);
      expect((await h.me(switched.cookie)).hospital?.id).toBe(a.id);
      expect((await h.call("/api/test/module", { cookie: switched.cookie })).body).toEqual({
        hospitalId: a.id,
      });
    });
  });

  // Cubre: CA-AUT-09, CA-AUT-10
  it("cambiar emite una sesión nueva y solo a un hospital propio", async () => {
    await withAuth(async (h) => {
      const { a, b, email } = await twoHospitals(h);
      const foreign = await h.hospital("ajeno");
      const first = (await switchTo(h, await h.signIn(email), a.id)).cookie;
      const [before] = await h.db.select().from(session);

      h.clock.now = new Date(h.clock.now.getTime() + 60_000);
      const second = (await switchTo(h, first, b.id)).cookie;

      expect((await h.call("/api/me", { cookie: first })).status).toBe(401);
      expect((await h.me(second)).hospital?.id).toBe(b.id);
      const sessions = await h.db.select().from(session);
      expect(sessions).toHaveLength(1);
      // El tope de 30 días no se alarga.
      expect(sessions[0]?.createdAt).toEqual(before?.createdAt);

      const denied = await switchTo(h, second, foreign.id);
      expect(denied.status).toBe(403);
      expect(denied.body?.error).toBe("NotAMember");
      expect((await h.me(second)).hospital?.id).toBe(b.id);
    });
  });

  // Cubre: CA-AUT-11
  it("la baja parcial no afecta al otro hospital", async () => {
    await withAuth(async (h) => {
      const { a, b, email, inA } = await twoHospitals(h);
      const old = await h.signIn(email);

      await h.db.transaction(async (tx) => {
        await tx
          .update(membership)
          .set({ status: "suspended" })
          .where(eq(membership.id, inA.membershipId));
        await revokeHospitalAccess(tx, {
          hospitalId: a.id,
          accountId: inA.accountId,
          now: h.clock.now,
        });
      });

      expect((await h.call("/api/me", { cookie: old })).status).toBe(401);
      const cookie = await h.signIn(email);
      expect((await h.me(cookie)).hospital?.id).toBe(b.id);
      expect((await switchTo(h, cookie, a.id)).body?.error).toBe("NotAMember");
    });
  });

  // Cubre: CA-AUT-16
  it("una solicitud aprobada después se usa sin volver a entrar", async () => {
    await withAuth(async (h) => {
      const a = await h.hospital("a");
      const email = uniqueEmail("nuevo");
      await h.invite(a.id, email);
      const cookie = await h.signIn(email);
      expect((await h.call("/api/test/module", { cookie })).status).toBe(403);
      const created = await h.call("/api/memberships/request", {
        method: "POST",
        cookie,
        body: { hospitalId: a.id, alias: "Nuevo", role: "tutor" },
      });
      expect(created.status).toBe(201);
      expect((await h.call("/api/test/module", { cookie })).status).toBe(403);

      await h.db.update(membership).set({ status: "active" }).where(eq(membership.alias, "Nuevo"));

      expect((await h.call("/api/test/module", { cookie })).body).toEqual({ hospitalId: a.id });
      const [stored] = await h.db.select().from(session);
      expect(stored?.activeHospitalId).toBe(a.id);
    });
  });
});

// Cubre: RF-AUT-09
describe("caducidad de la sesión", () => {
  it("se renueva con el uso y caduca tras 12 horas sin él", async () => {
    await withAuth(async (h) => {
      const a = await h.hospital("a");
      const [email = ""] = a.adminEmails;
      const cookie = await h.signIn(email);
      const hours = (n: number) => new Date(h.clock.now.getTime() + n * 3_600_000);

      h.clock.now = hours(11);
      expect((await h.call("/api/me", { cookie })).status).toBe(200);
      h.clock.now = hours(11);
      expect((await h.call("/api/me", { cookie })).status).toBe(200);
      h.clock.now = hours(12);
      expect((await h.call("/api/me", { cookie })).status).toBe(401);
    });
  });
});
