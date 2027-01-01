// Cubre: CA-BIB-01, CA-BIB-04, CA-BIB-05, CA-BIB-06, CA-BIB-07, CA-BIB-10
import {
  enrollment,
  ensureAccount,
  hospital,
  itinerary,
  membership,
  moduleLink,
  platformRoleAssignment,
  studyModule,
  uuidv7,
} from "@aeris/db";
import type { LibraryResponse } from "@aeris/shared";
import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { seedTest } from "../../../packages/db/src/testing/seed-test.js";
import { type Harness, uniqueEmail, withAuth } from "./support/auth.js";
import { staffed } from "./support/courses.js";
import {
  addQuestions,
  confirm,
  createdModule,
  publish,
  residentOf,
  unpublish,
} from "./support/modules.js";

const link = (title: string, source = "") => ({
  title,
  source,
  url: "https://example.org/lectura",
});

async function libraryOf(h: Harness, cookie: string, query = ""): Promise<LibraryResponse> {
  const response = await h.call(`/api/library${query}`, { cookie });
  expect(response.status).toBe(200);
  return response.body as unknown as LibraryResponse;
}

const namesOf = (library: LibraryResponse) => library.modules.map((m) => m.name);

const statusOf = async (h: Harness, cookie: string, moduleId: string) =>
  (await h.call(`/api/library?moduleId=${moduleId}`, { cookie })).status;

async function scenario(h: Harness) {
  const s = await staffed(h);
  const { itineraryId } = await h.courseNamed(s.hospital.id, "R1");
  const create = (change: Record<string, unknown>) => createdModule(h, s.tutor, itineraryId, change);
  const published = async (change: Record<string, unknown>) => {
    const id = await create(change);
    const questions = await addQuestions(h, s.hospital.id, id, 1);
    expect((await publish(h, s.tutor, id)).status).toBe(204);
    return { id, questions };
  };
  return { ...s, itineraryId, create, published };
}

async function platformOn(h: Harness, hospitalId: string): Promise<string> {
  const email = uniqueEmail("plataforma");
  const accountId = await h.db.transaction((tx) => ensureAccount(tx, email));
  await h.db.insert(platformRoleAssignment).values({ accountId, role: "platform_admin" });
  const response = await h.call("/api/session/switch", {
    method: "POST",
    cookie: await h.signIn(email),
    body: { hospitalId },
  });
  expect(response.status).toBe(204);
  return response.cookie;
}

describe("biblioteca", () => {
  // Cubre: CA-BIB-01
  it("piloto del residente: las 4 referencias en orden y nada más", async () => {
    await withAuth(async (h) => {
      await seedTest(h.db);
      const [valme] = await h.db.select().from(hospital).where(eq(hospital.slug, "valme"));
      if (!valme) throw new Error("Falta Valme");
      const email = uniqueEmail("biblioteca");
      await h.addMember(valme.id, email, { resident: "R1" });
      // Correos únicos: Mailpit es compartido y guarda enlaces de otras pruebas.
      const adminEmail = uniqueEmail("biblioteca-admin");
      await h.addMember(valme.id, adminEmail, { admin: true });
      const admin = await h.signIn(adminEmail);
      const { itineraryId, courseId: r1 } = await h.courseNamed(valme.id, "R1");
      const { courseId: r2 } = await h.courseNamed(valme.id, "R2");
      const other = await createdModule(h, admin, itineraryId, {
        name: "De otro curso",
        courseIds: [r2],
        bibliography: [link("Ajena")],
      });
      await addQuestions(h, valme.id, other, 1);
      expect((await publish(h, admin, other)).status).toBe(204);
      await createdModule(h, admin, itineraryId, {
        name: "Borrador",
        courseIds: [r1],
        bibliography: [link("En borrador")],
      });

      const library = await libraryOf(h, await h.signIn(email));

      expect(namesOf(library)).toEqual(["Urgencias básico"]);
      const [pilot] = library.modules;
      expect(pilot).toMatchObject({ published: true, canEdit: false });
      const titles = pilot?.resources.map((resource) => resource.title) ?? [];
      expect(titles).toHaveLength(4);
      expect(titles.filter((title) => title.includes("WSES 2020"))).toHaveLength(3);
      expect(titles.filter((title) => title.includes("Bolonia"))).toHaveLength(1);
      // El mismo orden que la ficha del módulo.
      const detail = await h.call(`/api/modules/${pilot?.id}`, { cookie: admin });
      expect(pilot?.resources).toEqual(
        (detail.body as unknown as { bibliography: unknown }).bibliography,
      );
    });
  });

  // Cubre: CA-BIB-04
  it("no asignado: ni otro curso ni borrador, y 404 por identificador", async () => {
    await withAuth(async (h) => {
      const s = await scenario(h);
      const resident = await residentOf(h, s.hospital.id);
      const own = await s.published({
        name: "De su curso",
        courseIds: [s.courses.R1],
        bibliography: [link("Guía", "Fuente 2020")],
      });
      const other = await s.published({
        courseIds: [s.courses.R2],
        bibliography: [link("Ajena")],
      });
      const draft = await s.create({ courseIds: [s.courses.R1], bibliography: [link("Oculta")] });

      expect((await libraryOf(h, resident.cookie)).modules).toEqual([
        {
          id: own.id,
          name: "De su curso",
          published: true,
          canEdit: false,
          resources: [link("Guía", "Fuente 2020")],
        },
      ]);
      expect(namesOf(await libraryOf(h, resident.cookie, `?moduleId=${own.id}`))).toEqual([
        "De su curso",
      ]);
      for (const id of [other.id, draft, "01900000-0000-7000-8000-000000000000"]) {
        expect(await statusOf(h, resident.cookie, id)).toBe(404);
      }
      expect(await statusOf(h, resident.cookie, "x")).toBe(422);
    });
  });

  // Cubre: CA-BIB-04
  it("suspendido: 403", async () => {
    await withAuth(async (h) => {
      const s = await scenario(h);
      const email = uniqueEmail("suspendido");
      const member = await h.addMember(s.hospital.id, email, { resident: "R1" });
      const cookie = await h.signIn(email);
      await libraryOf(h, cookie);
      await h.db
        .update(membership)
        .set({ status: "suspended" })
        .where(eq(membership.id, member.membershipId));

      expect((await h.call("/api/library", { cookie })).status).toBe(403);
    });
  });

  // Cubre: CA-BIB-05
  it("tutor: borradores marcados, nada de otro itinerario y módulos sin recursos", async () => {
    await withAuth(async (h) => {
      const s = await scenario(h);
      const resident = await residentOf(h, s.hospital.id);
      await s.create({ name: "Borrador", courseIds: [s.courses.R1], bibliography: [link("Una")] });
      const empty = await s.published({ name: "Sin recursos", courseIds: [s.courses.R1] });

      const otherItinerary = uuidv7();
      await h.db
        .insert(itinerary)
        .values({ id: otherItinerary, hospitalId: s.hospital.id, name: "Otro itinerario" });
      const foreign = uuidv7();
      await h.db.insert(studyModule).values({
        id: foreign,
        hospitalId: s.hospital.id,
        itineraryId: otherItinerary,
        name: "Ajeno",
        cover: 1,
        published: true,
      });
      await h.db.insert(moduleLink).values({
        id: uuidv7(),
        hospitalId: s.hospital.id,
        moduleId: foreign,
        kind: "bibliography",
        position: 1,
        title: "Ajena",
        url: "https://example.org/ajena",
      });

      const library = await libraryOf(h, s.tutor);

      expect(
        library.modules.map((m) => [m.name, m.published, m.canEdit, m.resources.length]),
      ).toEqual([
        ["Borrador", false, true, 1],
        ["Sin recursos", true, true, 0],
      ]);
      expect(await statusOf(h, s.tutor, foreign)).toBe(404);
      expect(await statusOf(h, s.tutor, empty.id)).toBe(200);
      expect((await libraryOf(h, resident.cookie)).modules).toEqual([]);
      // El administrador sí ve el del otro itinerario.
      expect(namesOf(await libraryOf(h, s.admin))).toContain("Ajeno");
    });
  });

  // Cubre: CA-BIB-06
  it("otro hospital: fuera del listado y 404", async () => {
    await withAuth(async (h) => {
      const s = await scenario(h);
      const other = await h.hospital("prueba");
      const [adminEmail = ""] = other.adminEmails;
      const otherAdmin = await h.signIn(adminEmail);
      const { itineraryId } = await h.courseNamed(other.id, "R1");
      const foreign = await createdModule(h, otherAdmin, itineraryId, {
        name: "De otro hospital",
        bibliography: [link("Ajena")],
      });

      expect(namesOf(await libraryOf(h, otherAdmin))).toEqual(["De otro hospital"]);
      expect((await libraryOf(h, s.admin)).modules).toEqual([]);
      expect(await statusOf(h, s.admin, foreign)).toBe(404);
    });
  });

  // Cubre: CA-BIB-07
  it("consulta de plataforma: como el administrador y sin editar", async () => {
    await withAuth(async (h) => {
      const s = await scenario(h);
      await s.create({ name: "Borrador", bibliography: [link("Una")] });
      await s.published({
        name: "Publicado",
        courseIds: [s.courses.R2],
        bibliography: [link("Dos")],
      });
      await s.create({ name: "Vacío" });
      const cookie = await platformOn(h, s.hospital.id);

      const library = await libraryOf(h, cookie);
      const forAdmin = await libraryOf(h, s.admin);

      expect(namesOf(forAdmin)).toEqual(["Borrador", "Publicado", "Vacío"]);
      expect(library.modules).toEqual(
        forAdmin.modules
          .filter((m) => m.resources.length > 0)
          .map((m) => ({ ...m, canEdit: false })),
      );
    });
  });

  // Cubre: CA-BIB-10
  it("empezado: visible tras cambiar de curso; oculto y 404 al despublicar", async () => {
    await withAuth(async (h) => {
      const s = await scenario(h);
      const resident = await residentOf(h, s.hospital.id);
      const module = await s.published({
        name: "Empezado",
        courseIds: [s.courses.R1],
        bibliography: [link("Guía")],
      });
      const [first] = module.questions;
      if (!first) throw new Error("Faltan preguntas");
      await confirm(h, s.hospital.id, resident.membershipId, first);
      await h.db
        .update(enrollment)
        .set({ courseId: s.courses.R2 })
        .where(eq(enrollment.membershipId, resident.membershipId));

      expect(namesOf(await libraryOf(h, resident.cookie))).toEqual(["Empezado"]);

      expect((await unpublish(h, s.tutor, module.id)).status).toBe(204);

      expect((await libraryOf(h, resident.cookie)).modules).toEqual([]);
      expect(await statusOf(h, resident.cookie, module.id)).toBe(404);
    });
  });
});
