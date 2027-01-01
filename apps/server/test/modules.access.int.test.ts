// Cubre: CA-MOD-01, CA-MOD-02, CA-MOD-06, CA-MOD-09, CA-MOD-11
import { describe, expect, it } from "vitest";
import { type Harness, withAuth } from "./support/auth.js";
import { staffed } from "./support/courses.js";
import {
  addQuestions,
  catalogOf,
  confirm,
  createdModule,
  detail,
  detailOf,
  moduleInput,
  namesOf,
  optionsOf,
  publish,
  putModule,
  residentOf,
  unpublish,
} from "./support/modules.js";

async function scenario(h: Harness) {
  const s = await staffed(h);
  const { itineraryId } = await h.courseNamed(s.hospital.id, "R1");
  const create = (change: Record<string, unknown>) => createdModule(h, s.tutor, itineraryId, change);
  const published = async (change: Record<string, unknown>) => {
    const id = await create(change);
    const questions = await addQuestions(h, s.hospital.id, id, 2);
    expect((await publish(h, s.tutor, id)).status).toBe(204);
    return { id, questions };
  };
  return { ...s, itineraryId, create, published };
}

describe("módulos: acceso", () => {
  it("catálogo del residente: solo los publicados de su curso o de él", async () => {
    await withAuth(async (h) => {
      const s = await scenario(h);
      const resident = await residentOf(h, s.hospital.id);
      await s.published({ name: "De su curso", courseIds: [s.courses.R1] });
      await s.published({ name: "Asignado a él", residentIds: [resident.membershipId] });
      await s.published({ name: "De otro curso", courseIds: [s.courses.R2] });
      await s.create({ name: "Borrador", courseIds: [s.courses.R1] });

      const catalog = await catalogOf(h, resident.cookie);

      expect(catalog.modules.map((m) => m.name).sort()).toEqual(["Asignado a él", "De su curso"]);
      expect(catalog).toMatchObject({ staff: false, canCreate: false });
      for (const card of catalog.modules) {
        expect(card).toMatchObject({
          canEdit: false,
          progress: { done: 0, total: 2 },
          overdue: false,
        });
      }
      const staff = await catalogOf(h, s.tutor);
      expect(staff).toMatchObject({ staff: true, canCreate: true });
      expect(staff.modules).toHaveLength(4);
      expect(staff.modules.every((m) => m.canEdit && m.progress === null)).toBe(true);
    });
  });

  it("nace borrador y el residente no lo ve", async () => {
    await withAuth(async (h) => {
      const s = await scenario(h);
      const resident = await residentOf(h, s.hospital.id);
      const id = await s.create({
        courseIds: [s.courses.R1],
        activities: [{ title: "Sesión", url: "https://example.org/sesion" }],
        bibliography: [{ title: "Guía", source: "", url: "https://example.org/guia" }],
      });

      const module = await detailOf(h, s.tutor, id);

      expect(module.published).toBe(false);
      expect(module.courses).toEqual([{ id: s.courses.R1, name: "R1" }]);
      expect(module.activities).toEqual([{ title: "Sesión", url: "https://example.org/sesion" }]);
      expect(module.bibliography).toEqual([
        { title: "Guía", source: "", url: "https://example.org/guia" },
      ]);
      expect(await namesOf(h, resident.cookie)).toEqual([]);
    });
  });

  it("ficha 404 para quien no es destinatario y para un borrador", async () => {
    await withAuth(async (h) => {
      const s = await scenario(h);
      const resident = await residentOf(h, s.hospital.id);
      const other = await s.published({ courseIds: [s.courses.R2] });
      const draft = await s.create({ courseIds: [s.courses.R1] });

      for (const id of [other.id, draft, "01900000-0000-7000-8000-000000000000"]) {
        expect((await detail(h, resident.cookie, id)).status).toBe(404);
      }
    });
  });

  it("despublicar lo quita al residente aunque lo hubiera empezado", async () => {
    await withAuth(async (h) => {
      const s = await scenario(h);
      const resident = await residentOf(h, s.hospital.id);
      const module = await s.published({ name: "Empezado", courseIds: [s.courses.R1] });
      const [first] = module.questions;
      if (!first) throw new Error("Faltan preguntas");
      await confirm(h, s.hospital.id, resident.membershipId, first);
      expect((await detailOf(h, resident.cookie, module.id)).progress).toEqual({
        done: 1,
        total: 2,
      });

      expect((await unpublish(h, s.tutor, module.id)).status).toBe(204);
      expect((await unpublish(h, s.tutor, module.id)).status).toBe(204);

      expect((await detail(h, resident.cookie, module.id)).status).toBe(404);
      expect(await namesOf(h, resident.cookie)).toEqual([]);
    });
  });

  it("sin nombres ni correos: opciones y ficha que recibe el tutor", async () => {
    await withAuth(async (h) => {
      const s = await scenario(h);
      const resident = await residentOf(h, s.hospital.id);
      const suspended = await h.addMember(s.hospital.id, "suspendido@fixture.example", {
        resident: "R2",
        status: "suspended",
        alias: "Zeta suspendido",
      });
      const id = await s.create({
        residentIds: [resident.membershipId, resident.membershipId],
      });
      expect(
        (
          await putModule(
            h,
            s.tutor,
            id,
            moduleInput({ residentIds: [resident.membershipId, suspended.membershipId] }),
          )
        ).status,
      ).toBe(204);

      const options = await optionsOf(h, s.tutor);
      const module = await detailOf(h, s.tutor, id);

      for (const body of [options, module]) {
        const text = JSON.stringify(body);
        for (const forbidden of ["firstName", "lastName", "email", "@", '"Ficticio"']) {
          expect(text).not.toContain(forbidden);
        }
      }
      expect(options.itineraries).toHaveLength(1);
      expect(options.itineraries[0]?.residents).toHaveLength(2);
      expect(module.residents).toHaveLength(2);
      expect(module.residents?.at(-1)).toEqual({
        membershipId: suspended.membershipId,
        alias: "Zeta suspendido",
        courseName: "R2",
        status: "suspended",
      });
    });
  });
});
