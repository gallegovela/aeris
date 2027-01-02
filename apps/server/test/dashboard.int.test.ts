// Paneles de inicio con sesiones reales. El reloj de partida es 2026-06-15.
import {
  ensureAccount,
  hospital as hospitalTable,
  invitation,
  membership,
  platformRoleAssignment,
} from "@aeris/db";
import {
  type AdminDashboard,
  adminDashboardSchema,
  type HospitalFigures,
  type PlatformDashboard,
  platformDashboardSchema,
  sumFigures,
  type TrackingResponse,
  trackingSummary,
  type TutorDashboard,
  tutorDashboardSchema,
} from "@aeris/shared";
import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { type Harness, uniqueEmail, withAuth } from "./support/auth.js";
import { invite, staffed } from "./support/courses.js";
import { addQuestions, confirm, createdModule, publish, residentOf } from "./support/modules.js";

const PANELS = ["admin", "tutor", "platform"] as const;

async function read<T>(h: Harness, cookie: string, panel: (typeof PANELS)[number]): Promise<T> {
  const response = await h.call(`/api/dashboard/${panel}`, { cookie });
  expect(response.status).toBe(200);
  return response.body as unknown as T;
}

const statuses = async (h: Harness, cookie?: string) => {
  const found = [];
  for (const panel of PANELS) {
    found.push((await h.call(`/api/dashboard/${panel}`, { cookie })).status);
  }
  return found;
};

const setMember = (h: Harness, id: string, set: Partial<typeof membership.$inferInsert>) =>
  h.db.update(membership).set(set).where(eq(membership.id, id));

async function platformCookie(h: Harness, hospitalId?: string): Promise<string> {
  const email = uniqueEmail("plataforma");
  const accountId = await h.db.transaction((tx) => ensureAccount(tx, email));
  await h.db.insert(platformRoleAssignment).values({ accountId, role: "platform_admin" });
  const cookie = await h.signIn(email);
  if (!hospitalId) return cookie;
  const switched = await h.call("/api/session/switch", {
    method: "POST",
    cookie,
    body: { hospitalId },
  });
  expect(switched.status).toBe(204);
  return switched.cookie;
}

const byCourse = (dashboard: AdminDashboard) =>
  dashboard.courses.map((c) => [c.courseName, c.residents, c.tutors]);

describe("paneles", () => {
  // Cubre: CA-DSH-02
  it("cifras del administrador, a ambos lados de la medianoche de Madrid", async () => {
    await withAuth(async (h) => {
      const s = await staffed(h);
      const long = new Date("2025-01-01T12:00:00Z");
      // Todo lo anterior queda fuera de las altas; después se fijan las nuevas.
      await h.db.update(membership).set({ createdAt: long, lastAccessOn: null });

      const add = async (
        options: Parameters<Harness["addMember"]>[2],
        set: Partial<typeof membership.$inferInsert>,
      ) => {
        const { membershipId } = await h.addMember(s.hospital.id, uniqueEmail("m"), options);
        await setMember(h, membershipId, { createdAt: long, ...set });
      };
      // Hoy−29 en Madrid empieza a las 22:00Z del 16 de mayo.
      await add({ resident: "R1" }, { createdAt: new Date("2026-05-16T22:30:00Z") });
      await add({ resident: "R2" }, { createdAt: new Date("2026-05-16T21:30:00Z") });
      await add({ resident: "R3" }, { lastAccessOn: "2026-06-09" });
      await add({ resident: "R4" }, { lastAccessOn: "2026-06-08" });
      await add({ resident: "R5" }, { lastAccessOn: "2026-05-17" });
      await add({ resident: "R5" }, { lastAccessOn: "2026-05-16" });
      await add({ admin: true, tutor: ["R3"] }, { lastAccessOn: "2026-06-15" });
      await add({ resident: "R1" }, { status: "suspended", lastAccessOn: "2026-06-15" });

      const sent = async (createdAt: string, usedAt?: string) => {
        const id = await h.invite(s.hospital.id, uniqueEmail("i"), { resident: "R1" });
        await h.db
          .update(invitation)
          .set({ createdAt: new Date(createdAt), usedAt: usedAt ? new Date(usedAt) : null })
          .where(eq(invitation.id, id));
      };
      await sent("2026-06-07T22:30:00Z"); // creada el 8: 7 días
      await sent("2026-06-07T21:30:00Z"); // creada el 7: 8 días
      await sent("2026-04-01T10:00:00Z", "2026-05-16T22:30:00Z");
      await sent("2026-04-01T10:00:00Z", "2026-05-16T21:30:00Z");

      const dashboard = await read<AdminDashboard>(h, s.admin, "admin");

      expect(adminDashboardSchema.parse(dashboard)).toEqual(dashboard);
      // El administrador que consulta cuenta: su petición registra el acceso. El
      // tutor de `staffed` y el otro administrador no han entrado desde el borrado.
      expect(dashboard.activeUsers).toEqual({
        last7Days: { total: 3, admin: 2, tutor: 1, resident: 1 },
        last30Days: { total: 5, admin: 2, tutor: 1, resident: 3 },
      });
      expect(dashboard.newMembers30Days).toBe(1);
      expect(dashboard.invitations).toEqual({
        pending: 2,
        pendingOver7Days: 1,
        accepted30Days: 1,
      });
      expect(dashboard.suspended).toBe(1);
      expect(dashboard.people).toEqual({ residents: 6, tutors: 2, coursesWithoutTutor: 2 });
      expect(byCourse(dashboard)).toEqual([
        ["R1", 1, 1],
        ["R2", 1, 1],
        ["R3", 1, 1],
        ["R4", 1, 0],
        ["R5", 2, 0],
      ]);
    });
  });

  // Cubre: CA-DSH-03
  it("curso sin tutor: sin tutor, con tutor suspendido y con tutor que hoy es su residente", async () => {
    await withAuth(async (h) => {
      const s = await staffed(h);
      await h.addMember(s.hospital.id, uniqueEmail("susp"), {
        tutor: ["R3"],
        status: "suspended",
      });
      // Residente de R3 guardado en R3 y, a la vez, su tutor.
      await h.addMember(s.hospital.id, uniqueEmail("doble"), { resident: "R4", tutor: ["R4"] });

      const dashboard = await read<AdminDashboard>(h, s.admin, "admin");

      expect(byCourse(dashboard)).toEqual([
        ["R1", 0, 1],
        ["R2", 0, 1],
        ["R3", 0, 0],
        ["R4", 1, 0],
        ["R5", 0, 0],
      ]);
      expect(dashboard.people.coursesWithoutTutor).toBe(3);
    });
  });

  // Cubre: CA-DSH-04
  it("panel del tutor: solo sus cursos y sus invitaciones, con claves exactas", async () => {
    await withAuth(async (h) => {
      const s = await staffed(h);
      const add = async (resident: "R1" | "R3", lastAccessOn: string) => {
        const { membershipId } = await h.addMember(s.hospital.id, uniqueEmail("r"), { resident });
        await setMember(h, membershipId, { lastAccessOn });
      };
      await add("R1", "2026-06-15");
      await add("R1", "2026-06-01");
      await add("R3", "2026-06-15");
      const own = { email: uniqueEmail("suya"), alias: "Suya" };
      expect((await invite(h, s.tutor, s.courses.R1, own)).status).toBe(201);
      const other = { email: uniqueEmail("ajena"), alias: "Ajena" };
      expect((await invite(h, s.admin, s.courses.R1, other)).status).toBe(201);

      const dashboard = await read<TutorDashboard>(h, s.tutor, "tutor");

      expect(tutorDashboardSchema.parse(dashboard)).toEqual(dashboard);
      expect(Object.keys(dashboard).sort()).toEqual([
        "activeResidents7Days",
        "courses",
        "pendingInvitations",
        "progress",
        "residentsAtRisk",
      ]);
      expect(dashboard.courses.map((c) => Object.keys(c).sort())).toEqual(
        Array(2).fill(["courseId", "courseName", "itineraryName", "residents"]),
      );
      expect(dashboard.courses.map((c) => [c.courseName, c.residents])).toEqual([
        ["R1", 2],
        ["R2", 0],
      ]);
      expect(dashboard.activeResidents7Days).toBe(1);
      expect(dashboard.pendingInvitations).toBe(1);
      expect((await h.call("/api/dashboard/admin", { cookie: s.tutor })).status).toBe(403);
    });
  });

  // Cubre: CA-SEG-14
  it("avance y atención: coinciden con las filas del seguimiento del tutor", async () => {
    await withAuth(async (h) => {
      const s = await staffed(h);
      const { itineraryId } = await h.courseNamed(s.hospital.id, "R1");
      const moduleId = await createdModule(h, s.admin, itineraryId, {
        courseIds: [s.courses.R1, s.courses.R3],
        mandatory: true,
        startDate: "2026-01-01",
        dueDate: "2026-12-31",
      });
      const questions = await addQuestions(h, s.hospital.id, moduleId, 4);
      expect((await publish(h, s.admin, moduleId)).status).toBe(204);
      const behind = await residentOf(h, s.hospital.id, "R1");
      const done = await residentOf(h, s.hospital.id, "R1");
      // Fuera de sus cursos: no cuenta.
      const foreign = await residentOf(h, s.hospital.id, "R3");
      for (const q of questions) await confirm(h, s.hospital.id, done.membershipId, q);
      for (const q of questions.slice(0, 2)) {
        await confirm(h, s.hospital.id, foreign.membershipId, q);
      }

      const dashboard = await read<TutorDashboard>(h, s.tutor, "tutor");
      const response = await h.call("/api/tracking", { cookie: s.tutor });
      const { rows } = response.body as unknown as TrackingResponse;

      expect(rows.map((row) => row.membershipId).sort()).toEqual(
        [behind.membershipId, done.membershipId].sort(),
      );
      expect(dashboard.progress).toEqual(trackingSummary(rows).progress);
      expect(dashboard.progress).toEqual({ done: 4, total: 8 });
      expect(dashboard.residentsAtRisk).toBe(trackingSummary(rows).residentsAtRisk);
      expect(dashboard.residentsAtRisk).toBe(1);
      expect(JSON.stringify(dashboard)).not.toMatch(/Alias |@|Ficticio/);
    });
  });

  // Cubre: CA-DSH-05
  it("residente sin paneles: 403 en las tres, y 401 sin sesión", async () => {
    await withAuth(async (h) => {
      const s = await staffed(h);
      const email = uniqueEmail("residente");
      await h.addMember(s.hospital.id, email, { resident: "R1" });

      expect(await statuses(h, await h.signIn(email))).toEqual([403, 403, 403]);
      expect(await statuses(h)).toEqual([401, 401, 401]);
    });
  });

  // Cubre: CA-DSH-07
  it("filas y totales: una por hospital activo", async () => {
    await withAuth(async (h) => {
      const s = await staffed(h);
      const other = await h.hospital("otro");
      await h.addMember(other.id, uniqueEmail("r"), { resident: "R1" });
      const archived = await h.hospital("archivado");
      await h.db
        .update(hospitalTable)
        .set({ status: "archived" })
        .where(eq(hospitalTable.id, archived.id));

      const dashboard = await read<PlatformDashboard>(h, await platformCookie(h), "platform");

      expect(platformDashboardSchema.parse(dashboard)).toEqual(dashboard);
      expect(dashboard.hospitals.map((x) => x.hospitalId)).toEqual([other.id, s.hospital.id]);
      const figures: HospitalFigures[] = dashboard.hospitals.map((x) => x.figures);
      expect(dashboard.totals).toEqual(sumFigures(figures));
      expect(figures.map((x) => x.people.residents)).toEqual([1, 0]);
    });
  });

  // Cubre: CA-DSH-07
  it("solo plataforma: cualquier otro rol recibe 403", async () => {
    await withAuth(async (h) => {
      const s = await staffed(h);
      for (const cookie of [s.admin, s.tutor]) {
        expect((await h.call("/api/dashboard/platform", { cookie })).status).toBe(403);
      }
    });
  });

  // Cubre: CA-DSH-08
  it("consulta de plataforma: el panel de administrador del hospital elegido", async () => {
    await withAuth(async (h) => {
      const s = await staffed(h);
      const viewer = await platformCookie(h, s.hospital.id);
      // La primera lectura fija el acceso del administrador, que cuenta después.
      await read(h, s.admin, "admin");

      expect(await read(h, viewer, "admin")).toEqual(await read(h, s.admin, "admin"));
      expect((await h.call("/api/dashboard/tutor", { cookie: viewer })).status).toBe(403);
      // Sin hospital elegido no hay de dónde leer.
      const nowhere = await platformCookie(h);
      expect((await h.call("/api/dashboard/admin", { cookie: nowhere })).status).toBe(403);
    });
  });

  // Cubre: CA-DSH-10
  it("aislamiento: los datos de otro hospital no cambian ninguna cifra", async () => {
    await withAuth(async (h) => {
      const s = await staffed(h);
      const other = await h.hospital("otro");
      const before = [
        await read(h, s.admin, "admin"),
        await read(h, s.tutor, "tutor"),
        await read(h, s.admin, "admin"),
      ];

      await h.addMember(other.id, uniqueEmail("r"), { resident: "R1" });
      await h.addMember(other.id, uniqueEmail("t"), { tutor: ["R3"], status: "suspended" });
      await h.invite(other.id, uniqueEmail("i"), { resident: "R2" });
      await h.db
        .update(membership)
        .set({ lastAccessOn: "2026-06-15" })
        .where(eq(membership.hospitalId, other.id));

      expect(await read(h, s.tutor, "tutor")).toEqual(before[1]);
      expect(await read(h, s.admin, "admin")).toEqual(before[2]);
    });
  });
});
