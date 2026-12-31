// Cubre: CA-MOD-10
import {
  ensureAccount,
  moduleCourse,
  moduleLink,
  moduleResident,
  platformRoleAssignment,
  studyModule,
} from "@aeris/db";
import { describe, expect, it } from "vitest";
import { type Harness, uniqueEmail, withAuth } from "./support/auth.js";
import { staffed } from "./support/courses.js";
import {
  addQuestions,
  catalogOf,
  createdModule,
  detailOf,
  moduleInput,
  postModule,
  publish,
  putModule,
  unpublish,
} from "./support/modules.js";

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

async function snapshot(h: Harness) {
  const rows = [];
  for (const table of [studyModule, moduleCourse, moduleResident, moduleLink]) {
    const found = await h.db.select().from(table);
    rows.push(found.map((row) => JSON.stringify(row)).sort());
  }
  return rows;
}

describe("módulos: consulta de plataforma", () => {
  it("lee como el administrador y no escribe nada", async () => {
    await withAuth(async (h) => {
      const s = await staffed(h);
      const { itineraryId } = await h.courseNamed(s.hospital.id, "R1");
      const draft = await createdModule(h, s.tutor, itineraryId, { courseIds: [s.courses.R1] });
      await addQuestions(h, s.hospital.id, draft, 1);
      const live = await createdModule(h, s.tutor, itineraryId, { courseIds: [s.courses.R2] });
      await addQuestions(h, s.hospital.id, live, 1);
      expect((await publish(h, s.tutor, live)).status).toBe(204);
      const cookie = await platformOn(h, s.hospital.id);

      const catalog = await catalogOf(h, cookie);
      const forAdmin = await catalogOf(h, s.admin);
      expect(catalog).toEqual({
        staff: true,
        canCreate: false,
        modules: forAdmin.modules.map((m) => ({ ...m, canEdit: false })),
      });
      expect(catalog.modules.map((m) => m.published).sort()).toEqual([false, true]);
      expect(await detailOf(h, cookie, draft)).toEqual({
        ...(await detailOf(h, s.admin, draft)),
        canEdit: false,
      });

      const before = await snapshot(h);
      const responses = [
        await postModule(h, cookie, { ...moduleInput(), itineraryId }),
        await putModule(h, cookie, draft, moduleInput({ name: "Cambiado" })),
        await publish(h, cookie, draft),
        await unpublish(h, cookie, live),
      ];

      for (const response of responses) expect(response.status).toBe(403);
      expect(await snapshot(h)).toEqual(before);
    });
  });
});
