import { invitation, membership } from "@aeris/db";
import type { MembershipView } from "@aeris/shared";
import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import {
  type GrantByName,
  type Harness,
  type Hospital,
  uniqueEmail,
  withAuth,
} from "./support/auth.js";

async function invited(h: Harness, hospital: Hospital, grant?: GrantByName) {
  const email = uniqueEmail("invitado");
  const invitationId = await h.invite(hospital.id, email, grant);
  return { email, invitationId, cookie: await h.signIn(email) };
}

const accept = (h: Harness, cookie: string | undefined, body: unknown) =>
  h.call("/api/memberships/accept", { method: "POST", cookie, body });

const view = (response: { body: unknown }) => response.body as MembershipView;

const membershipsOf = (h: Harness, alias: string) =>
  h.db.select().from(membership).where(eq(membership.alias, alias));

const usedAt = async (h: Harness, id: string) => {
  const [row] = await h.db.select().from(invitation).where(eq(invitation.id, id));
  return row?.usedAt;
};

describe("aceptar una invitación", () => {
  // Cubre: CA-CUR-02
  it("un invitado como residente de R2 queda activo sin más aprobación", async () => {
    await withAuth(async (h) => {
      const valme = await h.hospital("valme");
      const { cookie, invitationId } = await invited(h, valme, { resident: "R2" });
      expect((await h.me(cookie)).invitations).toMatchObject([
        { hospitalId: valme.id, isAdmin: false, courses: [{ courseName: "R2", role: "resident" }] },
      ]);

      const created = await accept(h, cookie, { hospitalId: valme.id, alias: "  Residente  " });

      expect(created.status).toBe(201);
      expect(view(created)).toMatchObject({
        alias: "Residente",
        isAdmin: false,
        status: "active",
        enrollments: [
          {
            courseName: "R2",
            itineraryName: "Cirugía General y Digestiva",
            role: "resident",
            joinDate: null,
          },
        ],
      });
      expect((await h.call("/api/test/module", { cookie })).status).toBe(200);
      const me = await h.me(cookie);
      expect(me.membership).toEqual(view(created));
      expect(me.invitations).toEqual([]);
      expect(await usedAt(h, invitationId)).toEqual(h.clock.now);
    });
  });

  // Cubre: CA-CUR-02
  it("residente de R2 incorporado hace un año sigue en R2; una fecha que no encaja, 422", async () => {
    await withAuth(async (h) => {
      const valme = await h.hospital("valme");
      const { email, cookie } = await invited(h, valme, { resident: "R2" });
      const data = { hospitalId: valme.id, alias: "Residente" };

      // El reloj de la prueba está en 2026-06-15: dos años atrás no cabe en R2.
      const mismatch = await accept(h, cookie, { ...data, joinDate: "2024-06-15" });
      expect(mismatch.status).toBe(422);
      expect(mismatch.body?.error).toBe("CourseMismatch");
      expect(await membershipsOf(h, "Residente")).toEqual([]);

      const created = await accept(h, cookie, { ...data, joinDate: "2025-06-15" });
      expect(created.status).toBe(201);
      expect(view(created).enrollments).toMatchObject([
        { courseName: "R2", joinDate: "2025-06-15" },
      ]);

      h.clock.now = new Date("2027-06-15T10:00:00Z");
      const later = await h.me(await h.signIn(email));
      expect(later.membership?.enrollments).toMatchObject([{ courseName: "R3" }]);
    });
  });

  // Cubre: CA-CUR-02, RF-CUR-05
  it("concede exactamente lo que fija la invitación; el tutor no lleva fecha", async () => {
    await withAuth(async (h) => {
      const valme = await h.hospital("valme");
      const staff = await invited(h, valme, { admin: true, tutor: ["R3", "R1"] });

      const created = await accept(h, staff.cookie, {
        hospitalId: valme.id,
        alias: "Tutora",
        joinDate: "2020-01-01",
      });

      expect(view(created)).toMatchObject({
        isAdmin: true,
        enrollments: [
          { courseName: "R1", role: "tutor", joinDate: null },
          { courseName: "R3", role: "tutor", joinDate: null },
        ],
      });
    });
  });

  // Cubre: CA-CUR-03
  it("no admite rol, curso ni marca de administrador del cliente", async () => {
    await withAuth(async (h) => {
      const valme = await h.hospital("valme");
      const { cookie, invitationId } = await invited(h, valme, { resident: "R2" });
      const data = { hospitalId: valme.id, alias: "Intruso" };

      for (const extra of [{ role: "tutor" }, { course: 5 }, { isAdmin: true }]) {
        const response = await accept(h, cookie, { ...data, ...extra });
        expect(response.status).toBe(422);
        expect(response.body?.error).toBe("ValidationError");
      }
      for (const alias of [" a ", "x".repeat(31)]) {
        expect((await accept(h, cookie, { ...data, alias })).status).toBe(422);
      }
      expect(await membershipsOf(h, "Intruso")).toEqual([]);
      expect(await usedAt(h, invitationId)).toBeNull();
    });
  });

  // Cubre: CA-CUR-04
  it("sin invitación para ese hospital o sin sesión no crea nada", async () => {
    await withAuth(async (h) => {
      const valme = await h.hospital("valme");
      const other = await h.hospital("otro");
      const { cookie } = await invited(h, valme);
      const data = { hospitalId: other.id, alias: "Ajeno" };

      const foreign = await accept(h, cookie, data);

      expect(foreign.status).toBe(403);
      expect(foreign.body?.error).toBe("NotInvited");
      expect((await accept(h, undefined, data)).status).toBe(401);
      expect(await membershipsOf(h, "Ajeno")).toEqual([]);
    });
  });

  // Cubre: CA-CUR-04
  it("una invitación usada o retirada no vale", async () => {
    await withAuth(async (h) => {
      const valme = await h.hospital("valme");
      const revoked = await invited(h, valme);
      const used = await invited(h, valme);
      const at = { revokedAt: h.clock.now };
      await h.db.update(invitation).set(at).where(eq(invitation.id, revoked.invitationId));
      await h.db
        .update(invitation)
        .set({ usedAt: h.clock.now })
        .where(eq(invitation.id, used.invitationId));

      for (const { cookie } of [revoked, used]) {
        const response = await accept(h, cookie, { hospitalId: valme.id, alias: "Tarde" });
        expect(response.status).toBe(403);
        expect(response.body?.error).toBe("NotInvited");
        expect((await h.me(cookie)).invitations).toEqual([]);
      }
      expect(await membershipsOf(h, "Tarde")).toEqual([]);
    });
  });

  // Cubre: CA-CUR-04
  it("dos envíos a la vez crean una sola membresía", async () => {
    await withAuth(async (h) => {
      const valme = await h.hospital("valme");
      const { cookie } = await invited(h, valme);

      const replies = await Promise.all(
        ["Uno", "Dos"].map((alias) => accept(h, cookie, { hospitalId: valme.id, alias })),
      );

      expect(replies.map((r) => r.status).sort()).toEqual([201, 409]);
      expect(replies.find((r) => r.status === 409)?.body?.error).toBe("AlreadyMember");
      expect((await h.me(cookie)).memberships).toHaveLength(1);
    });
  });

  it("rechaza un alias repetido", async () => {
    await withAuth(async (h) => {
      const valme = await h.hospital("valme");
      const first = await invited(h, valme);
      const second = await invited(h, valme);
      const data = { hospitalId: valme.id, alias: "Alias" };

      expect((await accept(h, first.cookie, data)).status).toBe(201);
      const taken = await accept(h, second.cookie, { ...data, alias: "ALIAS" });

      expect(taken.status).toBe(409);
      expect(taken.body?.error).toBe("AliasTaken");
      expect(await usedAt(h, second.invitationId)).toBeNull();
    });
  });

  // Cubre: CA-CUR-05
  it("un suspendido con una invitación nueva sigue suspendido", async () => {
    await withAuth(async (h) => {
      const valme = await h.hospital("valme");
      const email = uniqueEmail("suspendido");
      const { membershipId } = await h.addMember(valme.id, email, { status: "suspended" });
      const invitationId = await h.invite(valme.id, email, { admin: true });
      const cookie = await h.signIn(email);
      expect((await h.me(cookie)).invitations).toEqual([]);

      const response = await accept(h, cookie, { hospitalId: valme.id, alias: "Otra vez" });

      expect(response.status).toBe(409);
      expect(response.body?.error).toBe("AlreadyMember");
      const [row] = await h.db.select().from(membership).where(eq(membership.id, membershipId));
      expect(row).toMatchObject({ status: "suspended", isAdmin: false });
      expect(await usedAt(h, invitationId)).toBeNull();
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
