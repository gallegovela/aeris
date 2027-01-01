// Último acceso por membresía: solo el día, una escritura diaria (RF-DSH-09).
import { ensureAccount, membership, platformRoleAssignment } from "@aeris/db";
import { eq, sql } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { type Harness, uniqueEmail, withAuth } from "./support/auth.js";

async function stored(h: Harness, membershipId: string) {
  const [row] = await h.db
    .select({ on: membership.lastAccessOn, version: sql<string>`xmin::text` })
    .from(membership)
    .where(eq(membership.id, membershipId));
  return row;
}

/** Miembro activo con sesión abierta. El reloj de partida es 2026-06-15 en Madrid. */
async function member(h: Harness) {
  const hospital = await h.hospital("valme");
  const email = uniqueEmail("acceso");
  const { membershipId, accountId } = await h.addMember(hospital.id, email);
  return { hospital, email, membershipId, accountId, cookie: await h.signIn(email) };
}

// Cubre: CA-DSH-06
describe("último acceso", () => {
  it("queda en el día de hoy con una sola escritura aunque haya varias peticiones", async () => {
    await withAuth(async (h) => {
      const s = await member(h);
      expect((await stored(h, s.membershipId))?.on).toBeNull();

      await h.me(s.cookie);
      const first = await stored(h, s.membershipId);
      expect(first?.on).toBe("2026-06-15");

      await h.me(s.cookie);
      expect((await stored(h, s.membershipId))?.version).toBe(first?.version);
    });
  });

  it("al día siguiente en Madrid se actualiza", async () => {
    await withAuth(async (h) => {
      h.clock.now = new Date("2026-06-15T21:00:00Z");
      const s = await member(h);
      await h.me(s.cookie);
      expect((await stored(h, s.membershipId))?.on).toBe("2026-06-15");

      // Las 00:30 del día 16 en Madrid.
      h.clock.now = new Date("2026-06-15T22:30:00Z");
      await h.me(s.cookie);
      expect((await stored(h, s.membershipId))?.on).toBe("2026-06-16");
    });
  });

  it("un miembro suspendido no escribe nada", async () => {
    await withAuth(async (h) => {
      const s = await member(h);
      await h.db
        .update(membership)
        .set({ status: "suspended" })
        .where(eq(membership.id, s.membershipId));

      await h.me(s.cookie);
      expect((await stored(h, s.membershipId))?.on).toBeNull();
    });
  });

  it("una consulta de plataforma sin membresía no escribe nada", async () => {
    await withAuth(async (h) => {
      const hospital = await h.hospital("valme");
      const email = uniqueEmail("plataforma");
      const accountId = await h.db.transaction((tx) => ensureAccount(tx, email));
      await h.db.insert(platformRoleAssignment).values({ accountId, role: "platform_admin" });
      const switched = await h.call("/api/session/switch", {
        method: "POST",
        cookie: await h.signIn(email),
        body: { hospitalId: hospital.id },
      });
      expect(switched.status).toBe(204);

      const read = await h.call("/api/dashboard/admin", { cookie: switched.cookie });
      expect(read.status).toBe(200);
      const rows = await h.db.select({ on: membership.lastAccessOn }).from(membership);
      expect(rows.map((row) => row.on)).toEqual([null, null]);
    });
  });
});
