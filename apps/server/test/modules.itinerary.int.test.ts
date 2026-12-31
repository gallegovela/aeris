// Cubre: CA-MOD-08
import { course, itinerary, uuidv7 } from "@aeris/db";
import { describe, expect, it } from "vitest";
import { type Harness, withAuth } from "./support/auth.js";
import { staffed } from "./support/courses.js";
import {
  createdModule,
  detail,
  detailOf,
  moduleInput,
  optionsOf,
  postModule,
  publish,
  putModule,
  residentOf,
  unpublish,
} from "./support/modules.js";

/** Un segundo itinerario en el que el tutor no lo es, con un curso y un residente. */
async function scenario(h: Harness) {
  const s = await staffed(h);
  const hospitalId = s.hospital.id;
  const { itineraryId } = await h.courseNamed(hospitalId, "R1");
  const other = { itineraryId: uuidv7(), courseId: uuidv7() };
  await h.db
    .insert(itinerary)
    .values({ id: other.itineraryId, hospitalId, name: "Itinerario ficticio" });
  await h.db.insert(course).values({
    id: other.courseId,
    hospitalId,
    itineraryId: other.itineraryId,
    position: 1,
    name: "R1",
  });
  return { ...s, itineraryId, other };
}

describe("módulos: itinerario", () => {
  it("el tutor no crea ni edita en un itinerario en el que no es tutor", async () => {
    await withAuth(async (h) => {
      const s = await scenario(h);
      const id = await createdModule(h, s.admin, s.other.itineraryId);

      const responses = [
        await postModule(h, s.tutor, { ...moduleInput(), itineraryId: s.other.itineraryId }),
        await detail(h, s.tutor, id),
        await putModule(h, s.tutor, id, moduleInput({ name: "Cambiado" })),
        await publish(h, s.tutor, id),
        await unpublish(h, s.tutor, id),
      ];

      for (const response of responses) expect(response.status).toBe(404);
      expect((await detailOf(h, s.admin, id)).name).toBe("Módulo ficticio");
      expect((await optionsOf(h, s.tutor)).itineraries.map((i) => i.id)).toEqual([s.itineraryId]);
      expect((await optionsOf(h, s.admin)).itineraries).toHaveLength(2);
    });
  });

  it("un curso o un residente de otro itinerario da 422", async () => {
    await withAuth(async (h) => {
      const s = await scenario(h);
      const id = await createdModule(h, s.admin, s.other.itineraryId);
      const resident = await residentOf(h, s.hospital.id);

      for (const change of [
        { courseIds: [s.courses.R1] },
        { residentIds: [resident.membershipId] },
      ]) {
        const created = await postModule(h, s.admin, {
          ...moduleInput(change),
          itineraryId: s.other.itineraryId,
        });
        const updated = await putModule(h, s.admin, id, moduleInput(change));
        for (const response of [created, updated]) {
          expect(response.status).toBe(422);
          expect(response.body?.error).toBe("RecipientOutsideItinerary");
        }
      }
      expect(await detailOf(h, s.admin, id)).toMatchObject({ courses: [], residents: [] });
    });
  });
});
