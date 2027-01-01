// Cubre: CA-CAS-06, CA-CAS-10, CA-CAS-11
import { course, enrollment, itinerary, membership, uuidv7 } from "@aeris/db";
import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { type Harness, uniqueEmail, withAuth } from "./support/auth.js";
import {
  caseInput,
  casesSetup,
  casesSnapshot,
  createdCase,
  decide,
  decisions,
  postCase,
  putCase,
  residentCase,
  residentList,
  staffDetail,
  staffDetailOf,
  staffList,
  staffListOf,
} from "./support/cases.js";
import { platformOn } from "./support/questions.js";

async function setup(h: Harness) {
  const s = await casesSetup(h);
  const id = await createdCase(h, s.tutor, s.moduleId);
  return { ...s, id };
}

/** Las 4 operaciones docentes, con sus códigos. */
async function statuses(h: Harness, cookie: string, moduleId: string, id: string) {
  return [
    (await staffList(h, cookie, moduleId)).status,
    (await postCase(h, cookie, moduleId, caseInput({ title: "Nuevo" }))).status,
    (await staffDetail(h, cookie, id)).status,
    (await putCase(h, cookie, id, caseInput({ title: "Cambiado" }))).status,
  ];
}

const all = (status: number) => Array.from({ length: 4 }, () => status);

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

describe("casos clínicos: acceso y privacidad", () => {
  it("decisiones: ninguna respuesta docente las incluye ni cambia con ellas", async () => {
    await withAuth(async (h) => {
      const s = await setup(h);
      const platform = await platformOn(h, s.hospital.id);
      const views = async () =>
        Promise.all(
          [s.tutor, s.admin, platform].map(async (cookie) => [
            await staffListOf(h, cookie, s.moduleId),
            await staffDetailOf(h, cookie, s.id),
          ]),
        );
      const before = await views();

      expect((await decide(h, s.resident.cookie, s.id)).status).toBe(200);

      const after = await views();
      expect(after).toEqual(before);
      const text = JSON.stringify(after);
      expect(text).not.toContain("selected");
      expect(text).not.toContain("decision");
      expect(text).not.toContain(s.resident.membershipId);
      // Las rutas del residente solo dan lo propio: el docente no ve el caso por ellas.
      for (const cookie of [s.tutor, s.admin]) {
        expect((await residentCase(h, cookie, s.id)).status).toBe(404);
        expect((await residentList(h, cookie, s.moduleId)).status).toBe(404);
      }
      expect((await residentCase(h, platform, s.id)).status).toBe(403);
    });
  });

  it("el residente recibe 403 en las operaciones docentes", async () => {
    await withAuth(async (h) => {
      const s = await setup(h);
      const before = await casesSnapshot(h);

      expect(await statuses(h, s.resident.cookie, s.moduleId, s.id)).toEqual(all(403));
      expect(await casesSnapshot(h)).toEqual(before);
    });
  });

  it("otro itinerario: 404 sin cambios", async () => {
    await withAuth(async (h) => {
      const s = await setup(h);
      const cookie = await otherItineraryTutor(h, s.hospital.id);
      const before = await casesSnapshot(h);

      expect(await statuses(h, cookie, s.moduleId, s.id)).toEqual(all(404));
      expect(await casesSnapshot(h)).toEqual(before);
    });
  });

  it("otro hospital: 404 sin cambios, también para su residente", async () => {
    await withAuth(async (h) => {
      const s = await setup(h);
      const other = await h.hospital("otro");
      const admin = await h.signIn(other.adminEmails[0] ?? "");
      const tutorEmail = uniqueEmail("ajeno");
      await h.addMember(other.id, tutorEmail, { tutor: ["R1"] });
      const tutor = await h.signIn(tutorEmail);
      const residentEmail = uniqueEmail("ajeno");
      await h.addMember(other.id, residentEmail, { resident: "R1" });
      const resident = await h.signIn(residentEmail);
      const before = await casesSnapshot(h);

      for (const cookie of [admin, tutor]) {
        expect(await statuses(h, cookie, s.moduleId, s.id)).toEqual(all(404));
      }
      expect((await residentList(h, resident, s.moduleId)).status).toBe(404);
      expect((await residentCase(h, resident, s.id)).status).toBe(404);
      expect((await decide(h, resident, s.id)).status).toBe(404);
      expect(await casesSnapshot(h)).toEqual(before);
      expect(await decisions(h)).toEqual([]);
    });
  });

  it("plataforma: lee la lista y el detalle y no crea ni edita", async () => {
    await withAuth(async (h) => {
      const s = await setup(h);
      const cookie = await platformOn(h, s.hospital.id);
      const before = await casesSnapshot(h);

      const list = await staffListOf(h, cookie, s.moduleId);
      expect(list.canEdit).toBe(false);
      expect(list.cases).toEqual((await staffListOf(h, s.admin, s.moduleId)).cases);
      expect(await staffDetailOf(h, cookie, s.id)).toEqual(await staffDetailOf(h, s.admin, s.id));

      expect((await postCase(h, cookie, s.moduleId, caseInput())).status).toBe(403);
      expect((await putCase(h, cookie, s.id, caseInput({ title: "Cambiado" }))).status).toBe(403);
      expect((await decide(h, cookie, s.id)).status).toBe(403);
      expect(await casesSnapshot(h)).toEqual(before);
    });
  });

  it("suspendido: 403 en todas y nada cambia", async () => {
    await withAuth(async (h) => {
      const s = await setup(h);
      for (const membershipId of [s.tutorMember.membershipId, s.resident.membershipId]) {
        await h.db
          .update(membership)
          .set({ status: "suspended" })
          .where(eq(membership.id, membershipId));
      }
      const before = await casesSnapshot(h);

      expect(await statuses(h, s.tutor, s.moduleId, s.id)).toEqual(all(403));
      expect((await residentList(h, s.resident.cookie, s.moduleId)).status).toBe(403);
      expect((await residentCase(h, s.resident.cookie, s.id)).status).toBe(403);
      expect((await decide(h, s.resident.cookie, s.id)).status).toBe(403);
      expect(await casesSnapshot(h)).toEqual(before);
      expect(await decisions(h)).toEqual([]);
    });
  });

  it("sin sesión 401; id mal formado en rutas docentes 404; imagen ajena 404", async () => {
    await withAuth(async (h) => {
      const s = await setup(h);
      expect((await h.call(`/api/cases/${s.id}`)).status).toBe(401);
      expect((await staffDetail(h, s.tutor, "no-es-uuid")).status).toBe(404);
      const foreign = caseInput({ imageFileId: uuidv7() });
      expect((await postCase(h, s.tutor, s.moduleId, foreign)).status).toBe(404);
      expect((await putCase(h, s.tutor, s.id, foreign)).status).toBe(404);
    });
  });
});
