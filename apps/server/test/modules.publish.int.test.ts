// Cubre: CA-MOD-03, CA-MOD-04
import { describe, expect, it } from "vitest";
import { type Harness, withAuth } from "./support/auth.js";
import { staffed } from "./support/courses.js";
import {
  addQuestions,
  createdModule,
  detailOf,
  moduleInput,
  postModule,
  publish,
  putModule,
  retire,
} from "./support/modules.js";

async function scenario(h: Harness) {
  const s = await staffed(h);
  const { itineraryId } = await h.courseNamed(s.hospital.id, "R1");
  const create = (change: Record<string, unknown> = {}) =>
    createdModule(h, s.tutor, itineraryId, change);
  const isPublished = async (id: string) => (await detailOf(h, s.tutor, id)).published;
  return { ...s, itineraryId, create, isPublished };
}

describe("módulos: publicación", () => {
  it("sin preguntas no se publica", async () => {
    await withAuth(async (h) => {
      const s = await scenario(h);
      const id = await s.create({ courseIds: [s.courses.R1] });

      const response = await publish(h, s.tutor, id);

      expect(response.status).toBe(422);
      expect(response.body?.error).toBe("NoQuestions");
      expect(await s.isPublished(id)).toBe(false);
    });
  });

  it("con todas las preguntas retiradas no se publica", async () => {
    await withAuth(async (h) => {
      const s = await scenario(h);
      const id = await s.create({ courseIds: [s.courses.R1] });
      for (const q of await addQuestions(h, s.hospital.id, id, 2)) await retire(h, q.id);

      const response = await publish(h, s.tutor, id);

      expect(response.body?.error).toBe("NoQuestions");
      expect((await detailOf(h, s.tutor, id)).questionCount).toBe(0);
      expect(await s.isPublished(id)).toBe(false);
    });
  });

  it("sin destinatarios no se publica", async () => {
    await withAuth(async (h) => {
      const s = await scenario(h);
      const id = await s.create();
      await addQuestions(h, s.hospital.id, id, 1);

      const response = await publish(h, s.tutor, id);

      expect(response.status).toBe(422);
      expect(response.body?.error).toBe("NoRecipients");
      expect(await s.isPublished(id)).toBe(false);
    });
  });

  it("publicado sin destinatarios: el cambio se rechaza", async () => {
    await withAuth(async (h) => {
      const s = await scenario(h);
      const id = await s.create({ courseIds: [s.courses.R1] });
      await addQuestions(h, s.hospital.id, id, 1);
      expect((await publish(h, s.tutor, id)).status).toBe(204);
      // Repetir no es un error.
      expect((await publish(h, s.tutor, id)).status).toBe(204);

      const response = await putModule(h, s.tutor, id, moduleInput({ name: "Otro nombre" }));

      expect(response.status).toBe(422);
      expect(response.body?.error).toBe("NoRecipients");
      expect(await detailOf(h, s.tutor, id)).toMatchObject({
        name: "Módulo ficticio",
        published: true,
        courses: [{ id: s.courses.R1, name: "R1" }],
      });
    });
  });

  it("datos no válidos: 422 sin cambios", async () => {
    await withAuth(async (h) => {
      const s = await scenario(h);
      const id = await s.create();
      const invalid = [
        { startDate: "2026-02-02", dueDate: "2026-02-01" },
        { name: "a".repeat(91) },
        { activities: [{ title: "Actividad", url: "http://example.org" }] },
        { bibliography: [{ title: "Guía", source: "", url: "http://example.org" }] },
      ];

      for (const change of invalid) {
        const created = await postModule(h, s.tutor, {
          ...moduleInput(change),
          itineraryId: s.itineraryId,
        });
        const updated = await putModule(h, s.tutor, id, moduleInput(change));
        for (const response of [created, updated]) {
          expect(response.status).toBe(422);
          expect(response.body?.error).toBe("ValidationError");
        }
      }
      const itinerary = { ...moduleInput(), itineraryId: s.itineraryId };
      expect((await putModule(h, s.tutor, id, itinerary)).status).toBe(422);
      expect((await detailOf(h, s.tutor, id)).name).toBe("Módulo ficticio");
    });
  });
});
