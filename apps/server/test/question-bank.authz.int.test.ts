// Cubre: CA-BNK-05, CA-BNK-10
import {
  course,
  enrollment,
  itinerary,
  membership,
  studyModule,
  uuidv7,
} from "@aeris/db";
import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { type Harness, uniqueEmail, withAuth } from "./support/auth.js";
import { residentOf } from "./support/modules.js";
import {
  bankSetup,
  bankSnapshot,
  createdQuestion,
  importCsv,
  questionInput,
  template,
} from "./support/questions.js";

/** Las 7 operaciones con recurso, con sus códigos. */
async function statuses(h: Harness, cookie: string, moduleId: string, id: string) {
  const call = async (path: string, method = "GET", body?: unknown) =>
    (await h.call(path, { method, cookie, body })).status;
  return [
    await call(`/api/modules/${moduleId}/questions`),
    await call(`/api/modules/${moduleId}/questions`, "POST", questionInput({ stem: "Nueva" })),
    (await h.download(`/api/questions/${id}`, cookie)).status,
    await call(`/api/questions/${id}`, "PUT", questionInput({ stem: "Cambiada" })),
    await call(`/api/questions/${id}`, "DELETE"),
    (await importCsv(h, cookie, moduleId, "Tema\n")).status,
    (await h.download(`/api/modules/${moduleId}/questions/export`, cookie)).status,
  ];
}

const all = (status: number) => Array.from({ length: 7 }, () => status);

async function setup(h: Harness) {
  const s = await bankSetup(h);
  const id = await createdQuestion(h, s.tutor, s.moduleId);
  return { ...s, id };
}

/** Tutor del hospital solo en un itinerario nuevo. */
async function otherItineraryTutor(h: Harness, hospitalId: string): Promise<string> {
  const email = uniqueEmail("otro");
  const { membershipId } = await h.addMember(hospitalId, email, { tutor: ["R1"] });
  const itineraryId = uuidv7();
  const courseId = uuidv7();
  await h.db.insert(itinerary).values({ id: itineraryId, hospitalId, name: "Otro ficticio" });
  await h.db
    .insert(course)
    .values({ id: courseId, hospitalId, itineraryId, name: "R1", position: 1 });
  await h.db
    .update(enrollment)
    .set({ itineraryId, courseId })
    .where(eq(enrollment.membershipId, membershipId));
  return h.signIn(email);
}

describe("banco de preguntas: acceso", () => {
  it("el residente recibe 403, también en la plantilla", async () => {
    await withAuth(async (h) => {
      const s = await setup(h);
      const resident = await residentOf(h, s.hospital.id);
      const before = await bankSnapshot(h);

      expect(await statuses(h, resident.cookie, s.moduleId, s.id)).toEqual(all(403));
      expect((await template(h, resident.cookie)).status).toBe(403);
      expect(await bankSnapshot(h)).toEqual(before);
    });
  });

  it("el tutor de otro itinerario recibe 404 y nada cambia", async () => {
    await withAuth(async (h) => {
      const s = await setup(h);
      const cookie = await otherItineraryTutor(h, s.hospital.id);
      const before = await bankSnapshot(h);

      expect(await statuses(h, cookie, s.moduleId, s.id)).toEqual(all(404));
      expect(await bankSnapshot(h)).toEqual(before);
    });
  });

  it("el docente de otro hospital recibe 404 y nada cambia", async () => {
    await withAuth(async (h) => {
      const s = await setup(h);
      const other = await h.hospital("otro");
      const admin = await h.signIn(other.adminEmails[0] ?? "");
      const tutorEmail = uniqueEmail("ajeno");
      await h.addMember(other.id, tutorEmail, { tutor: ["R1"] });
      const tutor = await h.signIn(tutorEmail);
      const before = await bankSnapshot(h);

      for (const cookie of [admin, tutor]) {
        expect(await statuses(h, cookie, s.moduleId, s.id)).toEqual(all(404));
      }
      expect(await bankSnapshot(h)).toEqual(before);
    });
  });

  it("el tutor suspendido no accede", async () => {
    await withAuth(async (h) => {
      const s = await setup(h);
      await h.db
        .update(membership)
        .set({ status: "suspended" })
        .where(eq(membership.id, s.tutorMember.membershipId));
      const before = await bankSnapshot(h);

      const found = await statuses(h, s.tutor, s.moduleId, s.id);
      expect(found.every((status) => status === 403)).toBe(true);
      expect(await bankSnapshot(h)).toEqual(before);
    });
  });

  it("sin sesión 401; id mal formado y módulo retirado 404", async () => {
    await withAuth(async (h) => {
      const s = await setup(h);
      expect((await h.call(`/api/questions/${s.id}`)).status).toBe(401);
      expect((await h.call("/api/questions/no-es-uuid", { cookie: s.tutor })).status).toBe(404);
      await h.db
        .update(studyModule)
        .set({ retiredAt: h.clock.now })
        .where(eq(studyModule.id, s.moduleId));
      expect(await statuses(h, s.tutor, s.moduleId, s.id)).toEqual(all(404));
    });
  });
});
