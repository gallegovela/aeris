// Permisos, alcance y aislamiento de «Mi progreso» y «Seguimiento».
import { course as courseTable, enrollment, itinerary, uuidv7 } from "@aeris/db";
import {
  type ProgressResponse,
  progressRowSchema,
  type TrackingResponse,
  trackingRowSchema,
} from "@aeris/shared";
import { describe, expect, it } from "vitest";
import { type Harness, uniqueEmail, withAuth } from "./support/auth.js";
import { staffed } from "./support/courses.js";
import { listOperations } from "./support/inventory.js";
import { addQuestions, confirm, createdModule, publish, residentOf } from "./support/modules.js";
import { platformOn } from "./support/questions.js";
import { createApp } from "../src/app.js";

type Staff = Awaited<ReturnType<typeof staffed>>;

async function progress(h: Harness, cookie: string): Promise<ProgressResponse> {
  const response = await h.call("/api/progress", { cookie });
  expect(response.status).toBe(200);
  return response.body as unknown as ProgressResponse;
}

async function tracking(h: Harness, cookie: string, query = ""): Promise<TrackingResponse> {
  const response = await h.call(`/api/tracking${query}`, { cookie });
  expect(response.status).toBe(200);
  return response.body as unknown as TrackingResponse;
}

/** Módulo publicado, obligatorio salvo que se indique. */
async function published(
  h: Harness,
  s: Staff,
  courseIds: string[],
  change: Record<string, unknown> = {},
) {
  const { itineraryId } = await h.courseNamed(s.hospital.id, "R1");
  const moduleId = await createdModule(h, s.admin, itineraryId, {
    courseIds,
    mandatory: true,
    ...change,
  });
  const questions = await addQuestions(h, s.hospital.id, moduleId, 4);
  expect((await publish(h, s.admin, moduleId)).status).toBe(204);
  return { moduleId, questions };
}

const ids = (response: TrackingResponse) => response.rows.map((row) => row.membershipId).sort();

describe("seguimiento", () => {
  // Cubre: CA-SEG-04
  it("sin campos privados, nombres ni correos", async () => {
    await withAuth(async (h) => {
      const s = await staffed(h);
      const m = await published(h, s, [s.courses.R1]);
      const resident = await residentOf(h, s.hospital.id);
      const [first] = m.questions;
      if (!first) throw new Error("Faltan preguntas");
      await confirm(h, s.hospital.id, resident.membershipId, first);

      for (const cookie of [s.admin, s.tutor]) {
        const response = await tracking(h, cookie);
        expect(response.rows).toHaveLength(1);
        expect(trackingRowSchema.parse(response.rows[0])).toEqual(response.rows[0]);
        expect(JSON.stringify(response)).not.toMatch(
          /@|Nombre|"Ficticio"|selected|isCorrect|correct|favorite|doubtful|score/,
        );
      }
      const [own] = (await progress(h, resident.cookie)).rows;
      expect(progressRowSchema.parse(own)).toEqual(own);
    });
  });

  // Cubre: CA-SEG-05
  it("permisos: el residente solo ve lo suyo y no entra en el seguimiento", async () => {
    await withAuth(async (h) => {
      const s = await staffed(h);
      const m = await published(h, s, [s.courses.R1]);
      const resident = await residentOf(h, s.hospital.id);
      const other = await residentOf(h, s.hospital.id);
      const [first] = m.questions;
      if (!first) throw new Error("Faltan preguntas");
      await confirm(h, s.hospital.id, other.membershipId, first);

      expect((await h.call("/api/tracking", { cookie: resident.cookie })).status).toBe(403);
      expect((await progress(h, resident.cookie)).rows.map((row) => row.done)).toEqual([0]);
      expect((await progress(h, s.tutor)).rows).toEqual([]);
      expect((await h.call("/api/progress")).status).toBe(401);
      expect((await h.call("/api/tracking")).status).toBe(401);
      expect((await h.call("/api/tracking?moduleId=x", { cookie: s.tutor })).status).toBe(422);
      expect(await tracking(h, s.tutor, `?moduleId=${uuidv7()}`)).toMatchObject({ rows: [] });
    });
  });

  // Cubre: CA-SEG-06
  it("docentes sin fila: quien no es residente del módulo no aparece", async () => {
    await withAuth(async (h) => {
      const s = await staffed(h);
      await published(h, s, [s.courses.R1]);
      const resident = await residentOf(h, s.hospital.id);
      // Residente de un curso que no es destinatario.
      await residentOf(h, s.hospital.id, "R2");
      await h.addMember(s.hospital.id, uniqueEmail("admin-tutor"), { admin: true, tutor: ["R1"] });

      expect(ids(await tracking(h, s.admin))).toEqual([resident.membershipId]);
    });
  });

  // Cubre: CA-SEG-07
  it("solo retrasos: únicamente behind y overdue", async () => {
    await withAuth(async (h) => {
      const s = await staffed(h);
      const late = await published(h, s, [s.courses.R1], {
        startDate: "2026-01-01",
        dueDate: "2026-06-01",
      });
      const ongoing = await published(h, s, [s.courses.R1], {
        startDate: "2026-06-01",
        dueDate: "2026-06-29",
      });
      await published(h, s, [s.courses.R1]);
      await residentOf(h, s.hospital.id);

      const all = await tracking(h, s.tutor);
      expect(all.rows.map((row) => row.state).sort()).toEqual(["behind", "no_pace", "overdue"]);
      const filtered = await tracking(h, s.tutor, "?onlyBehind=true");
      expect(filtered.rows.map((row) => row.moduleId).sort()).toEqual(
        [late.moduleId, ongoing.moduleId].sort(),
      );
      // Las opciones de los filtros no cambian al filtrar.
      expect(filtered.modules).toEqual(all.modules);
      expect(filtered.residents).toEqual(all.residents);
    });
  });

  // Cubre: CA-SEG-08
  it("sin residentes: tres listas vacías", async () => {
    await withAuth(async (h) => {
      const s = await staffed(h);
      await published(h, s, [s.courses.R1]);
      await h.addMember(s.hospital.id, uniqueEmail("suspendido"), {
        resident: "R1",
        status: "suspended",
      });

      expect(await tracking(h, s.tutor)).toEqual({ rows: [], modules: [], residents: [] });
    });
  });

  // Cubre: CA-SEG-11
  it("dos hospitales: solo el activo, y el seguimiento no mezcla", async () => {
    await withAuth(async (h) => {
      const s = await staffed(h);
      const m = await published(h, s, [s.courses.R1]);
      const resident = await residentOf(h, s.hospital.id);
      const [first] = m.questions;
      if (!first) throw new Error("Faltan preguntas");
      await confirm(h, s.hospital.id, resident.membershipId, first);

      const { id: otherId, adminEmails } = await h.hospital("otro");
      const otherAdmin = await h.signIn(adminEmails[0] ?? "");
      const course = await h.courseNamed(otherId, "R1");
      const otherModule = await createdModule(h, otherAdmin, course.itineraryId, {
        courseIds: [course.courseId],
        mandatory: true,
      });
      await addQuestions(h, otherId, otherModule, 4);
      expect((await publish(h, otherAdmin, otherModule)).status).toBe(204);
      const there = await h.addMember(otherId, resident.email, { resident: "R1" });

      const switchTo = async (hospitalId: string) => {
        const response = await h.call("/api/session/switch", {
          method: "POST",
          cookie: await h.signIn(resident.email),
          body: { hospitalId },
        });
        expect(response.status).toBe(204);
        return response.cookie;
      };
      const here = await progress(h, await switchTo(s.hospital.id));
      expect(here.rows.map((row) => [row.moduleId, row.done])).toEqual([[m.moduleId, 1]]);
      const elsewhere = await progress(h, await switchTo(otherId));
      expect(elsewhere.rows.map((row) => [row.moduleId, row.done])).toEqual([[otherModule, 0]]);

      expect(ids(await tracking(h, s.admin))).toEqual([resident.membershipId]);
      expect(ids(await tracking(h, otherAdmin))).toEqual([there.membershipId]);
    });
  });

  // Cubre: CA-SEG-12
  it("alcance del tutor: sus cursos, sin mezclar itinerarios ni duplicar", async () => {
    await withAuth(async (h) => {
      const s = await staffed(h);
      const m = await published(h, s, [s.courses.R1, s.courses.R2, s.courses.R3]);
      const first = await residentOf(h, s.hospital.id, "R1");
      const second = await residentOf(h, s.hospital.id, "R2");
      const third = await residentOf(h, s.hospital.id, "R3");
      for (const q of m.questions.slice(0, 2)) {
        await confirm(h, s.hospital.id, first.membershipId, q);
      }

      // El primero está además en otro itinerario, con su módulo.
      const other = { itineraryId: uuidv7(), courseId: uuidv7() };
      await h.db
        .insert(itinerary)
        .values({ id: other.itineraryId, hospitalId: s.hospital.id, name: "Otro ficticio" });
      await h.db.insert(courseTable).values({
        id: other.courseId,
        hospitalId: s.hospital.id,
        itineraryId: other.itineraryId,
        position: 1,
        name: "O1",
      });
      await h.db.insert(enrollment).values({
        ...other,
        id: uuidv7(),
        hospitalId: s.hospital.id,
        membershipId: first.membershipId,
        role: "resident",
      });
      const foreign = await createdModule(h, s.admin, other.itineraryId, {
        courseIds: [other.courseId],
        mandatory: true,
      });
      await addQuestions(h, s.hospital.id, foreign, 4);
      expect((await publish(h, s.admin, foreign)).status).toBe(204);

      const mine = await tracking(h, s.tutor);
      expect(ids(mine)).toEqual([first.membershipId, second.membershipId].sort());
      expect(mine.rows.find((row) => row.membershipId === first.membershipId)?.done).toBe(2);
      expect(mine.modules.map((item) => item.moduleId)).toEqual([m.moduleId]);

      const all = await tracking(h, s.admin);
      expect(ids(all)).toEqual(
        [first.membershipId, first.membershipId, second.membershipId, third.membershipId].sort(),
      );
      expect(all.rows.filter((row) => row.moduleId === foreign)).toMatchObject([
        { membershipId: first.membershipId, courseName: "O1", done: 0 },
      ]);
    });
  });

  // Cubre: CA-SEG-15
  it("consulta de plataforma: la misma respuesta que el administrador, solo lectura", async () => {
    await withAuth(async (h) => {
      const s = await staffed(h);
      await published(h, s, [s.courses.R1]);
      await residentOf(h, s.hospital.id);
      const viewer = await platformOn(h, s.hospital.id);

      expect(await tracking(h, viewer)).toEqual(await tracking(h, s.admin));
      expect((await h.call("/api/progress", { cookie: viewer })).status).toBe(403);

      // Solo se lee el inventario de rutas: no se llama a ninguna dependencia.
      const app = createApp({
        db: h.db,
        checkDb: async () => true,
        checkStorage: async () => true,
        mailer: { sendMagicLink: async () => ({}), sendInvitation: async () => ({}) },
        appUrl: "http://localhost:3000",
      });
      const operations = listOperations(app)
        .filter((op) => op.path === "/api/tracking" || op.path === "/api/progress")
        .map((op) => `${op.method} ${op.path}`)
        .sort();
      expect(operations).toEqual(["GET /api/progress", "GET /api/tracking"]);
    });
  });

  // Cubre: CA-SEG-16
  it("no obligatorio: sale en Mi progreso y no en el seguimiento", async () => {
    await withAuth(async (h) => {
      const s = await staffed(h);
      const optional = await published(h, s, [s.courses.R1], { mandatory: false });
      const resident = await residentOf(h, s.hospital.id);

      expect((await progress(h, resident.cookie)).rows.map((row) => row.moduleId)).toEqual([
        optional.moduleId,
      ]);
      expect((await tracking(h, s.admin)).rows).toEqual([]);
    });
  });
});
