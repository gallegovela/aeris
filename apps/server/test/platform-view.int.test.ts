// Consulta de solo lectura del rol de plataforma, con sesiones reales.
import {
  account,
  assertNotLastAdmin,
  auditEvent,
  enrollment,
  ensureAccount,
  hospital,
  invitation,
  invitationCourse,
  membership,
  platformRoleAssignment,
} from "@aeris/db";
import type {
  CoursesResponse,
  InvitationsResponse,
  MeResponse,
  StudentsResponse,
} from "@aeris/shared";
import { and, eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { type Harness, type Hospital, uniqueEmail, withAuth } from "./support/auth.js";
import {
  enroll,
  invitations,
  invite,
  staffed,
  students,
  withdraw,
} from "./support/courses.js";

const switchTo = (h: Harness, cookie: string, hospitalId: string) =>
  h.call("/api/session/switch", { method: "POST", cookie, body: { hospitalId } });

const grantPlatform = async (h: Harness, accountId: string) => {
  await h.db.insert(platformRoleAssignment).values({ accountId, role: "platform_admin" });
};

const revokePlatform = async (h: Harness, accountId: string) => {
  await h.db.delete(platformRoleAssignment).where(eq(platformRoleAssignment.accountId, accountId));
};

/** Cuenta de plataforma sin membresía y con la sesión recién abierta. */
async function platformUser(h: Harness) {
  const email = uniqueEmail("plataforma");
  const accountId = await h.db.transaction((tx) => ensureAccount(tx, email));
  await grantPlatform(h, accountId);
  return { accountId, cookie: await h.signIn(email) };
}

async function choose(h: Harness, cookie: string, hospitalId: string): Promise<string> {
  const response = await switchTo(h, cookie, hospitalId);
  expect(response.status).toBe(204);
  return response.cookie;
}

/** A (con tutor, residente e invitación pendiente), B y la cuenta de plataforma. */
async function scenario(h: Harness) {
  const a = await staffed(h);
  const b: Hospital = await h.hospital("otro");
  const residentEmail = uniqueEmail("residente");
  await h.addMember(a.hospital.id, residentEmail, { resident: "R1" });
  const invited = await invite(h, a.tutor, a.courses.R1, {
    email: uniqueEmail("pendiente"),
    alias: "Pendiente",
  });
  expect(invited.status).toBe(201);
  return { a, b, residentEmail, platform: await platformUser(h) };
}

const read = async <T>(h: Harness, cookie: string, path: string): Promise<T> => {
  const response = await h.call(path, { cookie });
  expect(response.status).toBe(200);
  return response.body as unknown as T;
};

const courseNames = async (h: Harness, cookie: string) =>
  (await read<CoursesResponse>(h, cookie, "/api/courses")).courses.map((c) => c.name);

const studentsOf = async (h: Harness, cookie: string, courseId: string) =>
  (await read<StudentsResponse>(h, cookie, `/api/courses/${courseId}/students`)).students;

const invitationsOf = async (h: Harness, cookie: string, courseId: string) =>
  (await read<InvitationsResponse>(h, cookie, `/api/courses/${courseId}/invitations`)).invitations;

/** Todo lo que una escritura del panel o del perfil podría tocar. */
async function snapshot(h: Harness) {
  const tables = [membership, enrollment, invitation, invitationCourse, account, auditEvent];
  const rows = [];
  for (const table of tables) {
    const found = await h.db.select().from(table);
    rows.push(found.map((row) => JSON.stringify(row)).sort());
  }
  return rows;
}

describe("consulta de plataforma", () => {
  // Cubre: CA-HOS-10
  it("lo mismo que un administrador", async () => {
    await withAuth(async (h) => {
      const s = await scenario(h);
      const cookie = await choose(h, s.platform.cookie, s.a.hospital.id);

      const students = `/api/courses/${s.a.courses.R1}/students`;
      expect(await read(h, cookie, students)).toEqual(await read(h, s.a.admin, students));
      // Los mismos cursos, sin ninguna acción de escritura.
      const courses = await read<CoursesResponse>(h, s.a.admin, "/api/courses");
      expect(await read(h, cookie, "/api/courses")).toEqual({
        courses: courses.courses.map((c) => ({ ...c, inviteRoles: [], canEnroll: false })),
      });
      const forAdmin = await invitationsOf(h, s.a.admin, s.a.courses.R1);
      const forPlatform = await invitationsOf(h, cookie, s.a.courses.R1);
      expect(forAdmin.map((x) => x.withdrawable)).toEqual([true]);
      expect(forPlatform).toEqual(forAdmin.map((x) => ({ ...x, withdrawable: false })));

      const resident = (await studentsOf(h, cookie, s.a.courses.R1)).find(
        (x) => x.email === s.residentEmail,
      );
      expect(resident).toMatchObject({ firstName: "Nombre", lastName: "Ficticio" });

      const me = await h.me(cookie);
      expect(me.hospital).toMatchObject({ id: s.a.hospital.id, slug: "valme" });
      expect(me.membership).toBeNull();
      expect(me.platformHospitals.map((x) => x.id).sort()).toEqual(
        [s.a.hospital.id, s.b.id].sort(),
      );
    });
  });

  // Cubre: CA-AUT-39
  it("hospitales consultables", async () => {
    await withAuth(async (h) => {
      const s = await scenario(h);
      const archived = await h.hospital("archivado");
      await h.db.update(hospital).set({ status: "archived" }).where(eq(hospital.id, archived.id));

      const before: MeResponse = await h.me(s.platform.cookie);
      expect(before.platformHospitals.map((x) => x.slug)).toEqual(["otro", "valme"]);
      expect(before.hospital).toBeNull();

      const cookie = await choose(h, s.platform.cookie, s.b.id);
      const me = await h.me(cookie);
      expect(me.hospital).toMatchObject({ id: s.b.id, slug: "otro" });
      expect(me.membership).toBeNull();
      expect(me.memberships).toEqual([]);

      expect((await h.me(s.a.tutor)).platformHospitals).toEqual([]);
    });
  });

  // Cubre: CA-HOS-12
  it("no modifica nada", async () => {
    await withAuth(async (h) => {
      const s = await scenario(h);
      const cookie = await choose(h, s.platform.cookie, s.a.hospital.id);
      const [pending] = await invitationsOf(h, cookie, s.a.courses.R1);
      const before = await snapshot(h);

      const responses = [
        await invite(h, cookie, s.a.courses.R1, { email: uniqueEmail("x"), alias: "Equis" }),
        await withdraw(h, cookie, s.a.courses.R1, pending?.id ?? ""),
        await enroll(h, cookie, s.a.courses.R1, { email: s.residentEmail, role: "tutor" }),
        await h.call("/api/me/profile", {
          method: "PATCH",
          cookie,
          body: { firstName: "Nombre", lastName: "Ficticio", alias: "Plataforma" },
        }),
      ];

      for (const response of responses) expect(response.status).toBe(403);
      expect(await snapshot(h)).toEqual(before);
    });
  });

  // Cubre: CA-HOS-14
  it("otro hospital: sus cursos no existen", async () => {
    await withAuth(async (h) => {
      const s = await scenario(h);
      const cookie = await choose(h, s.platform.cookie, s.a.hospital.id);
      const foreign = (await h.courseNamed(s.b.id, "R1")).courseId;

      expect((await students(h, cookie, foreign)).status).toBe(404);
      expect((await invitations(h, cookie, foreign)).status).toBe(404);
    });
  });

  // Cubre: CA-HOS-14
  it("sin hospital elegido no obtiene datos de ninguno", async () => {
    await withAuth(async (h) => {
      const s = await scenario(h);
      const { cookie } = s.platform;

      expect((await h.me(cookie)).hospital).toBeNull();
      expect((await h.call("/api/courses", { cookie })).status).toBe(403);
      expect((await students(h, cookie, s.a.courses.R1)).status).toBe(403);
    });
  });

  // Cubre: CA-HOS-15, CA-AUT-10
  it("sin rol de plataforma no elige un hospital ajeno", async () => {
    await withAuth(async (h) => {
      const s = await scenario(h);
      const archived = await h.hospital("archivado");
      await h.db.update(hospital).set({ status: "archived" }).where(eq(hospital.id, archived.id));

      const rejected = await switchTo(h, s.a.tutor, s.b.id);
      expect(rejected.status).toBe(403);
      expect(rejected.body?.error).toBe("NotAMember");
      expect(rejected.setCookie).toBe("");
      expect((await h.me(s.a.tutor)).hospital?.id).toBe(s.a.hospital.id);

      for (const id of [archived.id, "01900000-0000-7000-8000-000000000000"]) {
        const response = await switchTo(h, s.platform.cookie, id);
        expect(response.status).toBe(403);
        expect(response.body?.error).toBe("NotAMember");
      }
    });
  });

  // Cubre: CA-HOS-16
  it("retirar el rol cierra la consulta en la siguiente petición", async () => {
    await withAuth(async (h) => {
      const s = await scenario(h);
      const cookie = await choose(h, s.platform.cookie, s.a.hospital.id);
      expect((await h.call("/api/courses", { cookie })).status).toBe(200);

      await revokePlatform(h, s.platform.accountId);

      expect((await h.call("/api/courses", { cookie })).status).toBe(401);
    });
  });

  // Cubre: CA-HOS-16
  it("retirar el rol siendo miembro deja solo lo de su membresía", async () => {
    await withAuth(async (h) => {
      const s = await scenario(h);
      await grantPlatform(h, s.a.tutorMember.accountId);
      expect(await courseNames(h, s.a.tutor)).toHaveLength(5);

      await revokePlatform(h, s.a.tutorMember.accountId);

      expect(await courseNames(h, s.a.tutor)).toEqual(["R1", "R2"]);
    });
  });

  // Cubre: CA-HOS-16
  it("archivar el hospital cierra la consulta", async () => {
    await withAuth(async (h) => {
      const s = await scenario(h);
      const cookie = await choose(h, s.platform.cookie, s.a.hospital.id);

      await h.db
        .update(hospital)
        .set({ status: "archived" })
        .where(eq(hospital.id, s.a.hospital.id));

      expect((await h.call("/api/courses", { cookie })).status).toBe(401);
    });
  });

  // Cubre: CA-HOS-17
  it("miembro con rol menor: lee como administrador y escribe como tutor", async () => {
    await withAuth(async (h) => {
      const s = await scenario(h);
      const email = uniqueEmail("tutor-plataforma");
      const member = await h.addMember(s.a.hospital.id, email, { tutor: ["R1"] });
      await grantPlatform(h, member.accountId);
      const cookie = await h.signIn(email);

      expect(await courseNames(h, cookie)).toEqual(["R1", "R2", "R3", "R4", "R5"]);
      await h.addMember(s.a.hospital.id, uniqueEmail("r2"), { resident: "R2" });
      const [second] = await studentsOf(h, cookie, s.a.courses.R2);
      expect(second).toMatchObject({ firstName: "Nombre", lastName: "Ficticio" });

      const data = { email: uniqueEmail("nueva"), alias: "Nueva" };
      expect((await invite(h, cookie, s.a.courses.R1, data)).status).toBe(201);
      const other = { email: uniqueEmail("ajena"), alias: "Ajena" };
      expect((await invite(h, cookie, s.a.courses.R2, other)).status).toBe(404);

      const list = await invitationsOf(h, cookie, s.a.courses.R1);
      expect(list.map((x) => [x.alias, x.withdrawable]).sort()).toEqual([
        ["Nueva", true],
        ["Pendiente", false],
      ]);
    });
  });

  // Cubre: CA-HOS-17
  it("no cuenta como miembro ni como administrador", async () => {
    await withAuth(async (h) => {
      const s = await scenario(h);
      const cookie = await choose(h, s.platform.cookie, s.a.hospital.id);

      const names = await courseNames(h, cookie);
      for (const name of names) {
        const { courseId } = await h.courseNamed(s.a.hospital.id, name);
        const list = await studentsOf(h, cookie, courseId);
        expect(list.map((x) => x.email)).not.toContain(undefined);
        expect(list.map((x) => x.alias)).not.toContain("plataforma");
      }
      expect(
        await h.db
          .select()
          .from(membership)
          .where(eq(membership.accountId, s.platform.accountId)),
      ).toEqual([]);
      expect((await h.me(cookie)).memberships).toEqual([]);

      // Con un solo administrador activo, la consulta no sirve de relevo.
      const admins = await h.db
        .select({ id: membership.id })
        .from(membership)
        .where(and(eq(membership.hospitalId, s.a.hospital.id), eq(membership.isAdmin, true)));
      const [kept, removed] = admins;
      expect(admins).toHaveLength(2);
      await h.db
        .update(membership)
        .set({ status: "suspended" })
        .where(eq(membership.id, removed?.id ?? ""));
      await expect(
        h.db.transaction((tx) =>
          assertNotLastAdmin(tx, s.a.hospital.id, kept?.id ?? "", "suspend"),
        ),
      ).rejects.toMatchObject({ code: "LastAdmin" });
    });
  });
});
