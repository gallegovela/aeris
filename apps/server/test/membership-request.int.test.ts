import { membership } from "@aeris/db";
import { describe, expect, it } from "vitest";
import { type Harness, type Hospital, uniqueEmail, withAuth } from "./support/auth.js";

async function invited(h: Harness, valme: Hospital) {
  const email = uniqueEmail("invitado");
  await h.invite(valme.id, email);
  return { email, cookie: await h.signIn(email) };
}

const request = (h: Harness, cookie: string | undefined, body: unknown) =>
  h.call("/api/memberships/request", { method: "POST", cookie, body });

describe("solicitud de perfil", () => {
  // Cubre: CA-AUT-13
  it("guarda el curso actual indicado y sube en el siguiente aniversario", async () => {
    await withAuth(async (h) => {
      const valme = await h.hospital("valme");
      const { email, cookie } = await invited(h, valme);
      const data = { hospitalId: valme.id, alias: "Residente", role: "resident" };

      // El reloj de la prueba está en 2026-06-15.
      const mismatch = await request(h, cookie, { ...data, course: 1, joinDate: "2024-06-15" });
      expect(mismatch.status).toBe(422);
      expect(mismatch.body?.error).toBe("CourseMismatch");

      const created = await request(h, cookie, { ...data, course: 3, joinDate: "2024-06-15" });
      expect(created.status).toBe(201);
      expect(created.body).toMatchObject({ status: "pending", course: 3, joinDate: "2024-06-15" });
      expect((await h.me(cookie)).membership?.course).toBe(3);

      h.clock.now = new Date("2027-06-15T10:00:00Z");
      expect((await h.me(await h.signIn(email))).membership?.course).toBe(4);
    });
  });

  // Cubre: CA-AUT-14
  it("tras un rechazo vuelve a pendiente sobre la misma fila", async () => {
    await withAuth(async (h) => {
      const valme = await h.hospital("valme");
      const email = uniqueEmail("rechazado");
      const { membershipId } = await h.addMember(valme.id, email, { status: "rejected" });
      await h.invite(valme.id, email);
      const cookie = await h.signIn(email);
      expect((await h.me(cookie)).requestable).toEqual([
        { hospitalId: valme.id, hospitalName: "Hospital valme" },
      ]);

      const created = await request(h, cookie, {
        hospitalId: valme.id,
        alias: "  Otra vez  ",
        role: "resident",
        course: 2,
      });

      expect(created.status).toBe(201);
      expect(created.body).toMatchObject({ id: membershipId, status: "pending", course: 2 });
      const rows = await h.db.select().from(membership);
      const own = rows.filter((row) => row.id === membershipId || row.alias === "Otra vez");
      expect(own).toHaveLength(1);
      expect(own[0]).toMatchObject({ alias: "Otra vez", status: "pending", joinDate: null });
      expect((await h.me(cookie)).requestable).toEqual([]);
    });
  });

  // Cubre: RF-AUT-03
  it("un tutor se guarda sin curso ni fecha", async () => {
    await withAuth(async (h) => {
      const valme = await h.hospital("valme");
      const { cookie } = await invited(h, valme);

      const created = await request(h, cookie, {
        hospitalId: valme.id,
        alias: "Tutora",
        role: "tutor",
        course: 4,
        joinDate: "2020-01-01",
      });

      expect(created.body).toMatchObject({ role: "tutor", course: null, joinDate: null });
    });
  });

  // Cubre: RF-AUT-03
  it("rechaza sin invitación, alias repetido, segunda solicitud y datos no válidos", async () => {
    await withAuth(async (h) => {
      const valme = await h.hospital("valme");
      const other = await h.hospital("otro");
      const first = await invited(h, valme);
      const second = await invited(h, valme);
      const data = { hospitalId: valme.id, alias: "Alias", role: "tutor" };

      const foreign = await request(h, first.cookie, { ...data, hospitalId: other.id });
      expect(foreign.status).toBe(403);
      expect(foreign.body?.error).toBe("NotInvited");

      for (const body of [
        { ...data, alias: " a " },
        { ...data, alias: "x".repeat(31) },
        { ...data, role: "admin" },
        { ...data, role: "resident" },
        { ...data, role: "resident", course: 6 },
      ]) {
        expect((await request(h, first.cookie, body)).status).toBe(422);
      }
      expect((await request(h, undefined, data)).status).toBe(401);

      expect((await request(h, first.cookie, data)).status).toBe(201);
      const again = await request(h, first.cookie, { ...data, alias: "Otro alias" });
      expect(again.status).toBe(409);
      expect(again.body?.error).toBe("AlreadyMember");
      const taken = await request(h, second.cookie, { ...data, alias: "ALIAS" });
      expect(taken.status).toBe(409);
      expect(taken.body?.error).toBe("AliasTaken");
    });
  });
});

// Cubre: RF-AUT-09
describe("cerrar sesión", () => {
  it("borra la sesión y la cookie", async () => {
    await withAuth(async (h) => {
      const valme = await h.hospital("valme");
      const { cookie } = await invited(h, valme);

      const response = await h.call("/api/auth/logout", { method: "POST", cookie });

      expect(response.status).toBe(204);
      expect(response.setCookie).toContain("Max-Age=0");
      expect((await h.call("/api/me", { cookie })).status).toBe(401);
    });
  });
});
