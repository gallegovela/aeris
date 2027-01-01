import { ensureAccount, platformRoleAssignment } from "@aeris/db";
import type { CoursesResponse, InvitationsResponse, StudentsResponse } from "@aeris/shared";
import { describe, expect, it } from "vitest";
import { type Harness, uniqueEmail, withAuth } from "./support/auth.js";
import { invitations, invite, staffed, students } from "./support/courses.js";

const courseNames = async (h: Harness, cookie: string) => {
  const response = await h.call("/api/courses", { cookie });
  expect(response.status).toBe(200);
  return (response.body as unknown as CoursesResponse).courses.map((c) => c.name);
};

const studentsOf = async (h: Harness, cookie: string, courseId: string) => {
  const response = await students(h, cookie, courseId);
  expect(response.status).toBe(200);
  return (response.body as unknown as StudentsResponse).students;
};

const invitationsOf = async (h: Harness, cookie: string, courseId: string) => {
  const response = await invitations(h, cookie, courseId);
  expect(response.status).toBe(200);
  return (response.body as unknown as InvitationsResponse).invitations;
};

describe("panel del curso", () => {
  // Cubre: CA-CUR-15
  it("alcance del panel: el administrador todos los cursos y el tutor los suyos", async () => {
    await withAuth(async (h) => {
      const s = await staffed(h);
      const other = await h.hospital("otro");
      const foreign = (await h.courseNamed(other.id, "R1")).courseId;

      expect(await courseNames(h, s.admin)).toEqual(["R1", "R2", "R3", "R4", "R5"]);
      expect(await courseNames(h, s.tutor)).toEqual(["R1", "R2"]);
      for (const list of [students, invitations]) {
        expect((await list(h, s.tutor, s.courses.R3)).status).toBe(404);
        expect((await list(h, s.tutor, foreign)).status).toBe(404);
        expect((await list(h, s.admin, foreign)).status).toBe(404);
        expect((await list(h, s.admin, "no-es-un-uuid")).status).toBe(422);
      }
    });
  });

  const writes = async (h: Harness, cookie: string) => {
    const response = await h.call("/api/courses", { cookie });
    expect(response.status).toBe(200);
    return (response.body as unknown as CoursesResponse).courses.map((c) => [
      c.name,
      c.inviteRoles,
      c.canEnroll,
    ]);
  };
  const NAMES = ["R1", "R2", "R3", "R4", "R5"];
  const BOTH = ["resident", "tutor"];

  // Cubre: CA-DSH-08
  it("acciones que indica el servidor", async () => {
    await withAuth(async (h) => {
      const s = await staffed(h);
      const platformEmail = uniqueEmail("plataforma");
      const accountId = await h.db.transaction((tx) => ensureAccount(tx, platformEmail));
      await h.db.insert(platformRoleAssignment).values({ accountId, role: "platform_admin" });
      const signed = await h.signIn(platformEmail);
      const switched = await h.call("/api/session/switch", {
        method: "POST",
        cookie: signed,
        body: { hospitalId: s.hospital.id },
      });

      expect(await writes(h, s.admin)).toEqual(NAMES.map((name) => [name, BOTH, true]));
      expect(await writes(h, s.tutor)).toEqual([
        ["R1", ["resident"], false],
        ["R2", ["resident"], false],
      ]);
      expect(await writes(h, switched.cookie)).toEqual(NAMES.map((name) => [name, [], false]));
    });
  });

  // Cubre: CA-DSH-09
  it("tutor con plataforma: escribe en su curso y no en los ajenos", async () => {
    await withAuth(async (h) => {
      const s = await staffed(h);
      await h.db
        .insert(platformRoleAssignment)
        .values({ accountId: s.tutorMember.accountId, role: "platform_admin" });

      expect(await writes(h, s.tutor)).toEqual(
        NAMES.map((name) => [name, ["R1", "R2"].includes(name) ? ["resident"] : [], false]),
      );
      const data = { email: uniqueEmail("ajena"), alias: "Ajena" };
      expect((await invite(h, s.tutor, s.courses.R3, data)).status).toBe(404);
    });
  });

  // Cubre: CA-CUR-16
  it("residente sin acceso al panel ni a sus rutas", async () => {
    await withAuth(async (h) => {
      const s = await staffed(h);
      const email = uniqueEmail("residente");
      await h.addMember(s.hospital.id, email, { resident: "R1" });
      const cookie = await h.signIn(email);
      const data = { email: uniqueEmail("x"), alias: "Equis" };

      const responses = [
        await h.call("/api/courses", { cookie }),
        await students(h, cookie, s.courses.R1),
        await invitations(h, cookie, s.courses.R1),
        await invite(h, cookie, s.courses.R1, data),
      ];
      for (const response of responses) expect(response.status).toBe(403);
    });
  });

  // Cubre: CA-CUR-21
  it("alumnos: los residentes cuyo curso actual es ese, con su estado", async () => {
    await withAuth(async (h) => {
      const s = await staffed(h);
      const add = (alias: string, options: Parameters<Harness["addMember"]>[2]) =>
        h.addMember(s.hospital.id, uniqueEmail("alumno"), { alias, ...options });
      await add("Zoe", { resident: "R2" });
      await add("Ángel", { resident: "R2", status: "suspended" });
      // Guardado en R1 hace un año: hoy es de R2.
      await add("Berta", { resident: "R1", joinDate: "2025-06-15" });
      await add("Carlos", { resident: "R1" });

      const list = await studentsOf(h, s.admin, s.courses.R2);

      expect(list.map((x) => [x.alias, x.status])).toEqual([
        ["Ángel", "suspended"],
        ["Berta", "active"],
        ["Zoe", "active"],
      ]);
      expect(list[0]).toMatchObject({ firstName: "Nombre", lastName: "Ficticio" });
      expect(list[0]?.email).toContain("@fixture.example");
    });
  });

  // Cubre: CA-CUR-23
  it("sin datos de alumnos para el tutor: ni nombre, ni apellidos, ni correo", async () => {
    await withAuth(async (h) => {
      const s = await staffed(h);
      const email = uniqueEmail("alumno");
      await h.addMember(s.hospital.id, email, { alias: "Alumno", resident: "R1" });
      await invite(h, s.admin, s.courses.R1, {
        email: uniqueEmail("deadmin"),
        alias: "Del admin",
      });

      const list = await studentsOf(h, s.tutor, s.courses.R1);

      expect(list.map((x) => Object.keys(x).sort())).toEqual([
        ["alias", "membershipId", "status"],
      ]);
      const bodies = JSON.stringify([list, await invitationsOf(h, s.tutor, s.courses.R1)]);
      for (const secret of [email, "deadmin", "Ficticio", "firstName", "lastName"]) {
        expect(bodies).not.toContain(secret);
      }
    });
  });

  // Cubre: CA-CUR-21
  it("lista de invitaciones: pendientes y aceptadas, según quién consulta", async () => {
    await withAuth(async (h) => {
      const s = await staffed(h);
      const accepted = uniqueEmail("aceptada");
      const pending = uniqueEmail("pendiente");
      const admins = uniqueEmail("deadmin");
      await invite(h, s.tutor, s.courses.R1, { email: accepted, alias: "Aceptada" });
      await invite(h, s.tutor, s.courses.R1, { email: pending, alias: "Pendiente" });
      await invite(h, s.admin, s.courses.R1, {
        email: admins,
        alias: "Del admin",
        role: "tutor",
      });
      const cookie = await h.signIn(accepted);
      const me = await h.me(cookie);
      const body = {
        hospitalId: me.invitations[0]?.hospitalId,
        alias: "Aceptada",
        firstName: "Nombre",
        lastName: "Ficticio",
      };
      const created = await h.call("/api/memberships/accept", { method: "POST", cookie, body });
      expect(created.status).toBe(201);

      const forTutor = await invitationsOf(h, s.tutor, s.courses.R1);
      expect(forTutor).toMatchObject([
        { email: pending, alias: "Pendiente", status: "pending", withdrawable: true },
        { email: accepted, alias: "Aceptada", status: "accepted", withdrawable: false },
      ]);
      const forAdmin = await invitationsOf(h, s.admin, s.courses.R1);
      expect(forAdmin.map((x) => [x.email, x.role, x.status])).toEqual([
        [admins, "tutor", "pending"],
        [pending, "resident", "pending"],
        [accepted, "resident", "accepted"],
      ]);
      expect(await invitationsOf(h, s.admin, s.courses.R2)).toEqual([]);

      // Tras el aniversario, la pendiente sin fecha no se mueve de curso.
      h.clock.now = new Date("2027-06-15T10:00:00Z");
      const later = await h.signIn(s.adminEmail);
      expect((await invitationsOf(h, later, s.courses.R1)).map((x) => x.email)).toContain(pending);
    });
  });
});
