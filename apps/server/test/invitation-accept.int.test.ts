import { invitation, invitationCourse, membership } from "@aeris/db";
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

const NAMES = { firstName: "Nombre", lastName: "Ficticio" };

const accept = (h: Harness, cookie: string | undefined, body: object) =>
  h.call("/api/memberships/accept", { method: "POST", cookie, body: { ...NAMES, ...body } });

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
  it("residente de R2 incorporado hace un año sigue en R2 con la fecha de la invitación", async () => {
    await withAuth(async (h) => {
      const valme = await h.hospital("valme");
      const email = uniqueEmail("invitado");
      await h.invite(valme.id, email, { resident: "R2" }, { joinDate: "2025-06-15" });
      const cookie = await h.signIn(email);

      const created = await accept(h, cookie, { hospitalId: valme.id, alias: "Residente" });

      expect(created.status).toBe(201);
      expect(view(created).enrollments).toMatchObject([
        { courseName: "R2", joinDate: "2025-06-15" },
      ]);

      h.clock.now = new Date("2027-06-15T10:00:00Z");
      const later = await h.me(await h.signIn(email));
      expect(later.membership?.enrollments).toMatchObject([{ courseName: "R3" }]);
    });
  });

  // Cubre: CA-CUR-18
  it("el invitado ve el alias propuesto y queda activo con su nombre y apellidos", async () => {
    await withAuth(async (h) => {
      const valme = await h.hospital("valme");
      const email = uniqueEmail("invitado");
      await h.invite(valme.id, email, { resident: "R1" }, { alias: "Propuesto" });
      const cookie = await h.signIn(email);
      const before = await h.me(cookie);
      expect(before.invitations).toMatchObject([{ alias: "Propuesto" }]);
      expect(before.account).toMatchObject({ firstName: null, lastName: null });

      const created = await accept(h, cookie, { hospitalId: valme.id, alias: "Elegido" });

      expect(view(created).alias).toBe("Elegido");
      expect((await h.me(cookie)).account).toEqual({ email, ...NAMES });
    });
  });

  // Cubre: CA-CUR-19
  it("dos cursos: al aceptar tiene ambos", async () => {
    await withAuth(async (h) => {
      const valme = await h.hospital("valme");
      const { cookie } = await invited(h, valme, { resident: "R1", tutor: ["R3"] });

      const created = await accept(h, cookie, { hospitalId: valme.id, alias: "Doble" });

      expect(created.status).toBe(201);
      expect(view(created).enrollments).toMatchObject([
        { courseName: "R1", role: "resident" },
        { courseName: "R3", role: "tutor" },
      ]);
    });
  });

  // Cubre: CA-CUR-24
  it("aniversario antes de aceptar: el residente queda en el curso que le toca", async () => {
    await withAuth(async (h) => {
      const valme = await h.hospital("valme");
      const email = uniqueEmail("invitado");
      const invitationId = await h.invite(
        valme.id,
        email,
        { resident: "R2" },
        { joinDate: "2025-06-20" },
      );
      h.clock.now = new Date("2026-06-25T10:00:00Z");
      const cookie = await h.signIn(email);
      expect((await h.me(cookie)).invitations).toMatchObject([
        { courses: [{ courseName: "R3" }] },
      ]);

      const created = await accept(h, cookie, { hospitalId: valme.id, alias: "Avanza" });

      expect(view(created).enrollments).toMatchObject([{ courseName: "R3" }]);
      const rows = await h.db
        .select()
        .from(invitationCourse)
        .where(eq(invitationCourse.invitationId, invitationId));
      expect(rows).toMatchObject([
        { courseId: view(created).enrollments[0]?.courseId, grantedOn: "2026-06-25" },
      ]);
    });
  });

  // Cubre: CA-CUR-24, RF-CUR-04
  it("aniversario que junta residente y tutor en el mismo curso", async () => {
    await withAuth(async (h) => {
      const valme = await h.hospital("valme");
      const email = uniqueEmail("invitado");
      await h.invite(
        valme.id,
        email,
        { resident: "R1", tutor: ["R2"] },
        { joinDate: "2025-06-20" },
      );
      h.clock.now = new Date("2026-06-25T10:00:00Z");
      const cookie = await h.signIn(email);

      const created = await accept(h, cookie, { hospitalId: valme.id, alias: "Junta" });

      expect(created.status).toBe(201);
      expect(view(created).enrollments).toMatchObject([
        { courseName: "R2", role: "resident" },
        { courseName: "R2", role: "tutor" },
      ]);
    });
  });

  // Cubre: CA-CUR-02, RF-CUR-05
  it("concede exactamente lo que fija la invitación; el tutor no lleva fecha", async () => {
    await withAuth(async (h) => {
      const valme = await h.hospital("valme");
      const staff = await invited(h, valme, { admin: true, tutor: ["R3", "R1"] });

      const created = await accept(h, staff.cookie, { hospitalId: valme.id, alias: "Tutora" });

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

      const extras = [
        { role: "tutor" },
        { course: 5 },
        { isAdmin: true },
        { joinDate: "2025-06-15" },
      ];
      for (const extra of extras) {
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

  // Cubre: CA-CUR-18
  it("alias ocupado al aceptar: 409 y el invitado puede elegir otro", async () => {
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
      // Nada de la transacción fallida queda guardado.
      expect((await h.me(second.cookie)).account.firstName).toBeNull();
      expect((await accept(h, second.cookie, { ...data, alias: "Otro" })).status).toBe(201);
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
