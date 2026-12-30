import { auditEvent } from "@aeris/db";
import type { InviteResult } from "@aeris/shared";
import { describe, expect, it } from "vitest";
import { uniqueEmail, withAuth } from "./support/auth.js";
import {
  accountOf,
  adminMembershipId,
  grantedOf,
  invitationsOf,
  invite,
  staffed,
  withdraw,
} from "./support/courses.js";

const idOf = (response: { body: unknown }) => (response.body as InviteResult).invitationId;

// Cubre: CA-CUR-22
describe("retirar una invitación", () => {
  it("un curso: quita solo ese y la invitación sigue", async () => {
    await withAuth(async (h) => {
      const s = await staffed(h);
      const email = uniqueEmail("dos");
      const data = { email, alias: "Dos cursos" };
      const id = idOf(await invite(h, s.admin, s.courses.R1, data));
      await invite(h, s.admin, s.courses.R3, { ...data, role: "tutor" });

      expect((await withdraw(h, s.admin, s.courses.R1, id)).status).toBe(204);

      expect(await grantedOf(h, s.hospital, id)).toEqual(["R3 tutor"]);
      expect(await invitationsOf(h, email)).toMatchObject([{ revokedAt: null }]);
      expect((await withdraw(h, s.admin, s.courses.R1, id)).status).toBe(404);
    });
  });

  it("dos filas: el tutor quita solo la de residente y el administrador las dos", async () => {
    await withAuth(async (h) => {
      const s = await staffed(h);
      const createdBy = s.tutorMember.membershipId;
      const make = () =>
        h.invite(
          s.hospital.id,
          uniqueEmail("junta"),
          { resident: "R1", tutor: ["R2"] },
          { joinDate: "2025-06-20", createdBy },
        );
      const byTutor = await make();
      const byAdmin = await make();
      // El aniversario junta las dos filas en R2.
      h.clock.now = new Date("2026-06-25T10:00:00Z");
      const tutor = await h.signIn(s.tutorEmail);
      const admin = await h.signIn(s.adminEmail);

      expect((await withdraw(h, tutor, s.courses.R2, byTutor)).status).toBe(204);
      expect(await grantedOf(h, s.hospital, byTutor)).toEqual(["R2 tutor"]);
      const again = await withdraw(h, tutor, s.courses.R2, byTutor);
      expect([again.status, again.body?.error]).toEqual([403, "Forbidden"]);

      expect((await withdraw(h, admin, s.courses.R2, byAdmin)).status).toBe(204);
      expect(await grantedOf(h, s.hospital, byAdmin)).toEqual([]);
    });
  });

  it("borra el usuario que nunca entró y no tiene nada más", async () => {
    await withAuth(async (h) => {
      const s = await staffed(h);
      const email = uniqueEmail("nunca");
      const id = idOf(await invite(h, s.tutor, s.courses.R1, { email, alias: "Nunca" }));

      expect((await withdraw(h, s.tutor, s.courses.R1, id)).status).toBe(204);

      expect(await accountOf(h, email)).toBeUndefined();
      expect((await invitationsOf(h, email))[0]?.revokedAt).not.toBeNull();
      const actions = (await h.db.select().from(auditEvent)).map((e) => e.action);
      expect(actions.sort()).toEqual([
        "account.delete",
        "invitation.create",
        "invitation.withdraw",
      ]);
      // El alias queda libre.
      const next = { email: uniqueEmail("otra"), alias: "Nunca" };
      expect((await invite(h, s.tutor, s.courses.R1, next)).status).toBe(201);
    });
  });

  it("conserva el usuario que ya entró, es miembro o tiene otra invitación", async () => {
    await withAuth(async (h) => {
      const s = await staffed(h);
      const other = await h.hospital("otro");
      const entered = uniqueEmail("entro");
      const elsewhere = uniqueEmail("otrohospital");
      const member = uniqueEmail("miembro");
      const createdBy = await adminMembershipId(h, s.adminEmail);
      await h.addMember(other.id, member);
      await h.invite(other.id, elsewhere);
      const ids: string[] = [];
      for (const email of [entered, elsewhere, member]) {
        ids.push(await h.invite(s.hospital.id, email, { resident: "R1" }, { createdBy }));
      }
      await h.signIn(entered);

      for (const id of ids) {
        expect((await withdraw(h, s.admin, s.courses.R1, id)).status).toBe(204);
      }

      for (const email of [entered, elsewhere, member]) {
        expect(await accountOf(h, email)).toBeDefined();
      }
    });
  });

  it("ajena: ni la de otra persona, ni la de otro hospital, ni la ya aceptada", async () => {
    await withAuth(async (h) => {
      const s = await staffed(h);
      const other = await h.hospital("otro");
      const admins = idOf(
        await invite(h, s.admin, s.courses.R1, { email: uniqueEmail("a"), alias: "Ajena" }),
      );
      const foreign = await h.invite(other.id, uniqueEmail("b"));
      const email = uniqueEmail("usada");
      const used = await h.invite(s.hospital.id, email);
      const cookie = await h.signIn(email);
      const body = {
        hospitalId: s.hospital.id,
        alias: "Usada",
        firstName: "Nombre",
        lastName: "Ficticio",
      };
      await h.call("/api/memberships/accept", { method: "POST", cookie, body });

      expect((await withdraw(h, s.tutor, s.courses.R1, admins)).status).toBe(404);
      expect((await withdraw(h, s.admin, s.courses.R1, foreign)).status).toBe(404);
      expect((await withdraw(h, s.admin, s.courses.R1, used)).status).toBe(404);
      expect((await withdraw(h, cookie, s.courses.R1, admins)).status).toBe(403);
      expect(await grantedOf(h, s.hospital, admins)).toEqual(["R1 resident"]);
    });
  });
});
