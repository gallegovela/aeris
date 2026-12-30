import { setTimeout as sleep } from "node:timers/promises";
import {
  account,
  ensureAccount,
  hospital,
  invitation,
  membership,
  platformRoleAssignment,
  revokeHospitalAccess,
} from "@aeris/db";
import { eq, sql } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { type Harness, mailCount, uniqueEmail, withAuth } from "./support/auth.js";

const accountOf = async (h: Harness, email: string) => {
  const [row] = await h.db
    .select()
    .from(account)
    .where(sql`lower(${account.email}) = ${email}`);
  return row;
};

async function platformAccount(h: Harness, email: string) {
  const accountId = await h.db.transaction((tx) => ensureAccount(tx, email));
  await h.db.insert(platformRoleAssignment).values({ accountId, role: "platform_admin" });
}

/** Los envíos no se esperan: tras uno que sí llega, los demás habrían llegado. */
async function expectNoMail(h: Harness, emails: string[]) {
  const control = uniqueEmail("control");
  await platformAccount(h, control);
  expect(await h.requestLink(control)).toBe(202);
  await h.waitForToken(control);
  await sleep(1000);
  for (const email of emails) expect(await mailCount(email)).toBe(0);
}

describe("enlace mágico", () => {
  // Cubre: CA-AUT-01
  it("sirve de un solo uso y crea la sesión", async () => {
    await withAuth(async (h) => {
      const valme = await h.hospital("valme");
      const email = uniqueEmail("invitado");
      await h.invite(valme.id, email);
      expect(await h.requestLink(email)).toBe(202);
      const token = await h.waitForToken(email);

      const first = await h.redeem(token);
      expect(first.status).toBe(204);
      expect((await h.me(first.cookie)).account.email).toBe(email);
      // Canjear no crea ninguna membresía.
      expect((await h.me(first.cookie)).memberships).toEqual([]);

      const second = await h.redeem(token);
      expect(second.status).toBe(400);
      expect(second.body?.error).toBe("InvalidToken");
    });
  });

  // Cubre: CA-AUT-01
  it("caducado a los 15 minutos no sirve", async () => {
    await withAuth(async (h) => {
      const valme = await h.hospital("valme");
      const email = uniqueEmail("invitado");
      await h.invite(valme.id, email);
      await h.requestLink(email);
      const token = await h.waitForToken(email);

      h.clock.now = new Date(h.clock.now.getTime() + 15 * 60_000 + 1000);

      expect((await h.redeem(token)).body?.error).toBe("InvalidToken");
    });
  });

  // Cubre: CA-AUT-12
  it("abrir la URL no consume el token", async () => {
    await withAuth(async (h) => {
      const valme = await h.hospital("valme");
      const email = uniqueEmail("invitado");
      await h.invite(valme.id, email);
      await h.requestLink(email);
      const token = await h.waitForToken(email);

      await h.call("/acceso/entrar");
      await h.call("/acceso/entrar", { method: "HEAD" });
      expect((await h.call(`/api/auth/redeem?token=${token}`)).status).toBe(404);

      expect((await h.redeem(token)).status).toBe(204);
    });
  });

  // Cubre: CA-AUT-02
  it("sin acceso responde 202 y no envía correo", async () => {
    await withAuth(async (h) => {
      const valme = await h.hospital("valme");
      const unknown = uniqueEmail("nadie");
      const suspended = uniqueEmail("suspendido");
      const used = uniqueEmail("usada");
      const revoked = uniqueEmail("retirada");
      await h.addMember(valme.id, suspended, { status: "suspended" });
      const usedId = await h.invite(valme.id, used);
      const revokedId = await h.invite(valme.id, revoked);
      await h.db.update(invitation).set({ usedAt: h.clock.now }).where(eq(invitation.id, usedId));
      await h.db
        .update(invitation)
        .set({ revokedAt: h.clock.now })
        .where(eq(invitation.id, revokedId));

      const emails = [unknown, suspended, used, revoked];
      for (const email of emails) expect(await h.requestLink(email)).toBe(202);

      await expectNoMail(h, emails);
    });
  });

  // Cubre: CA-AUT-03
  it("los administradores del hospital verifican el correo en el primer acceso", async () => {
    await withAuth(async (h) => {
      const valme = await h.hospital("valme");
      const [email = ""] = valme.adminEmails;
      expect((await accountOf(h, email))?.emailVerifiedAt).toBeNull();

      const cookie = await h.signIn(email.toUpperCase());

      expect((await accountOf(h, email))?.emailVerifiedAt).not.toBeNull();
      expect((await h.me(cookie)).membership).toMatchObject({ isAdmin: true, status: "active" });
    });
  });

  // Cubre: CA-AUT-20
  it("una cuenta de plataforma entra sin membresías", async () => {
    await withAuth(async (h) => {
      const email = uniqueEmail("plataforma");
      await platformAccount(h, email);

      const cookie = await h.signIn(email);

      expect(await h.me(cookie)).toMatchObject({
        membership: null,
        hospital: null,
        platformRoles: ["platform_admin"],
      });
    });
  });
});

describe("pérdida de acceso", () => {
  // Cubre: CA-AUT-06
  it("la baja completa no envía correo y cierra las sesiones", async () => {
    await withAuth(async (h) => {
      const valme = await h.hospital("valme");
      const email = uniqueEmail("baja");
      await h.invite(valme.id, email);
      const { accountId, membershipId } = await h.addMember(valme.id, email);
      const cookie = await h.signIn(email);
      await h.requestLink(email);
      const pending = await h.waitForToken(email);

      await h.db.transaction(async (tx) => {
        await tx.update(membership).set({ status: "suspended" }).where(eq(membership.id, membershipId));
        await revokeHospitalAccess(tx, { hospitalId: valme.id, accountId, now: h.clock.now });
      });

      expect((await h.call("/api/me", { cookie })).status).toBe(401);
      expect((await h.redeem(pending)).body?.error).toBe("InvalidToken");
      const sent = await mailCount(email);
      expect(await h.requestLink(email)).toBe(202);
      await expectNoMail(h, []);
      expect(await mailCount(email)).toBe(sent);
    });
  });

  // Cubre: CA-AUT-19
  it("un hospital archivado no da acceso", async () => {
    await withAuth(async (h) => {
      const archived = await h.hospital("archivado");
      const other = await h.hospital("activo");
      const only = uniqueEmail("solo");
      const both = uniqueEmail("ambos");
      const platform = uniqueEmail("plataforma");
      await h.addMember(archived.id, only);
      await h.addMember(other.id, both);
      await h.invite(archived.id, both);
      await platformAccount(h, platform);
      await h.addMember(archived.id, platform);
      const onlyCookie = await h.signIn(only);
      const bothCookie = await h.signIn(both);

      await h.db.update(hospital).set({ status: "archived" }).where(eq(hospital.id, archived.id));

      expect((await h.call("/api/me", { cookie: onlyCookie })).status).toBe(401);
      expect(await h.requestLink(only)).toBe(202);
      const switched = await h.call("/api/session/switch", {
        method: "POST",
        cookie: bothCookie,
        body: { hospitalId: archived.id },
      });
      expect(switched.body?.error).toBe("NotAMember");
      const accepted = await h.call("/api/memberships/accept", {
        method: "POST",
        cookie: bothCookie,
        body: {
          hospitalId: archived.id,
          alias: "Archivado",
          firstName: "Nombre",
          lastName: "Ficticio",
        },
      });
      expect(accepted.body?.error).toBe("NotInvited");
      expect((await h.me(bothCookie)).invitations).toEqual([]);

      // Solo llegó el enlace con el que entró antes de archivarlo.
      await expectNoMail(h, []);
      expect(await mailCount(only)).toBe(1);
      const platformCookie = await h.signIn(platform);
      expect(await h.me(platformCookie)).toMatchObject({
        membership: null,
        memberships: [],
        platformRoles: ["platform_admin"],
      });
    });
  });
});
