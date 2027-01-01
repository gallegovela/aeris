// Cubre: CA-REG-06
import {
  membership,
  moduleCourse,
  moduleLink,
  moduleResident,
  studyModule,
} from "@aeris/db";
import { eq, inArray } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { type Harness, uniqueEmail, withAuth } from "./support/auth.js";
import { staffed } from "./support/courses.js";
import {
  addQuestions,
  catalogOf,
  createdModule,
  detail,
  moduleInput,
  optionsOf,
  postModule,
  publish,
  putModule,
  residentOf,
  unpublish,
} from "./support/modules.js";

/** Hospital A (`staffed`) y B, con un módulo publicado y un residente en B. */
async function scenario(h: Harness) {
  const a = await staffed(h);
  const b = await h.hospital("otro");
  const bAdmin = await h.signIn(b.adminEmails[0] ?? "");
  const { itineraryId, courseId } = await h.courseNamed(b.id, "R1");
  const resident = await residentOf(h, b.id);
  const moduleId = await createdModule(h, bAdmin, itineraryId, {
    name: "Módulo de B",
    courseIds: [courseId],
  });
  await addQuestions(h, b.id, moduleId, 1);
  expect((await publish(h, bAdmin, moduleId)).status).toBe(204);
  const own = await h.courseNamed(a.hospital.id, "R1");
  return { a, b: { id: b.id, itineraryId, courseId, moduleId, resident }, own };
}

async function snapshot(h: Harness) {
  const rows = [];
  for (const table of [studyModule, moduleCourse, moduleResident, moduleLink]) {
    const found = await h.db.select().from(table);
    rows.push(found.map((row) => JSON.stringify(row)).sort());
  }
  return rows;
}

describe("módulos: aislamiento", () => {
  it("otro hospital: su módulo no existe", async () => {
    await withAuth(async (h) => {
      const s = await scenario(h);
      const before = await snapshot(h);
      const { moduleId } = s.b;

      for (const cookie of [s.a.admin, s.a.tutor]) {
        const responses = [
          await detail(h, cookie, moduleId),
          await putModule(h, cookie, moduleId, moduleInput({ name: "Cambiado" })),
          await publish(h, cookie, moduleId),
          await unpublish(h, cookie, moduleId),
        ];
        for (const response of responses) expect(response.status).toBe(404);

        expect((await catalogOf(h, cookie)).modules).toEqual([]);
        const options = JSON.stringify(await optionsOf(h, cookie));
        for (const foreign of [s.b.itineraryId, s.b.courseId, s.b.resident.membershipId]) {
          expect(options).not.toContain(foreign);
        }
      }
      expect(await snapshot(h)).toEqual(before);
    });
  });

  it("itinerario de otro hospital: crear da 404", async () => {
    await withAuth(async (h) => {
      const s = await scenario(h);
      const before = await snapshot(h);

      for (const cookie of [s.a.admin, s.a.tutor]) {
        const body = { ...moduleInput(), itineraryId: s.b.itineraryId };
        expect((await postModule(h, cookie, body)).status).toBe(404);
      }
      expect(await snapshot(h)).toEqual(before);
    });
  });

  it("destinatario de otro hospital: 422", async () => {
    await withAuth(async (h) => {
      const s = await scenario(h);
      const id = await createdModule(h, s.a.admin, s.own.itineraryId);
      const before = await snapshot(h);

      for (const change of [
        { courseIds: [s.b.courseId] },
        { residentIds: [s.b.resident.membershipId] },
      ]) {
        const created = await postModule(h, s.a.admin, {
          ...moduleInput(change),
          itineraryId: s.own.itineraryId,
        });
        const updated = await putModule(h, s.a.admin, id, moduleInput(change));
        for (const response of [created, updated]) {
          expect(response.status).toBe(422);
          expect(response.body?.error).toBe("RecipientOutsideItinerary");
        }
      }
      expect(await snapshot(h)).toEqual(before);
    });
  });

  it("perfil suspendido: 403 en las siete operaciones y nada cambia", async () => {
    await withAuth(async (h) => {
      const s = await scenario(h);
      const hospitalId = s.a.hospital.id;
      const resident = await residentOf(h, hospitalId);
      const { itineraryId } = s.own;
      const id = await createdModule(h, s.a.admin, itineraryId, { courseIds: [s.a.courses.R1] });
      await addQuestions(h, hospitalId, id, 1);
      const adminEmail = uniqueEmail("suspendido");
      const admin = await h.addMember(hospitalId, adminEmail, { admin: true });
      const adminCookie = await h.signIn(adminEmail);
      await h.db
        .update(membership)
        .set({ status: "suspended" })
        .where(
          inArray(membership.id, [
            admin.membershipId,
            s.a.tutorMember.membershipId,
            resident.membershipId,
          ]),
        );
      const before = await snapshot(h);

      for (const cookie of [adminCookie, s.a.tutor, resident.cookie]) {
        const responses = [
          await h.call("/api/modules", { cookie }),
          await detail(h, cookie, id),
          await h.call("/api/module-options", { cookie }),
          await postModule(h, cookie, { ...moduleInput(), itineraryId }),
          await putModule(h, cookie, id, moduleInput({ name: "Cambiado" })),
          await publish(h, cookie, id),
          await unpublish(h, cookie, id),
        ];
        for (const response of responses) expect(response.status).toBe(403);
      }
      expect(await snapshot(h)).toEqual(before);
      const [row] = await h.db.select().from(studyModule).where(eq(studyModule.id, id));
      expect(row?.published).toBe(false);
    });
  });
});
