import { membership, questionConfirmation } from "@aeris/db";
import { createRoute, z } from "@hono/zod-openapi";
import { and, eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import {
  attempt,
  questionAnswer,
  questionMark,
  studyCursor,
} from "../../../packages/db/src/schema/private.js";
import { createApp } from "../src/app.js";
import { createRouter, defineRoute } from "../src/http/route.js";
import { testResolver } from "./support/actors.js";
import { type Fixture, withFixture } from "./support/fixtures.js";
import { ALLOWED_KEYS, checkPrivacy, PROBES } from "./support/privacy.js";

const appFor = (f: Fixture) =>
  createApp({
    db: f.db,
    checkDb: async () => true,
    checkStorage: async () => true,
    resolveActor: testResolver(f.actors),
    mailer: { sendMagicLink: async () => ({}), sendInvitation: async () => ({}) },
    appUrl: "http://localhost:3000",
    files: { storage: f.storage, encryptionKey: Buffer.alloc(32) },
  });

const responses = { 200: { description: "ok" } };
const staff = { auth: { action: "module.write" }, "x-audience": "staff" } as const;

/** Aplicación con una ruta que filtra por cada regla del comprobador. */
function leakingApp(f: Fixture) {
  const router = createRouter();
  const ownerRows = and(
    eq(questionAnswer.hospitalId, f.hospitalId),
    eq(questionAnswer.membershipId, f.ownerMembershipId),
  );
  // Agregado de los aciertos del titular, con un nombre inocuo.
  const successRate = async () => {
    const rows = await f.db.select().from(questionAnswer).where(ownerRows);
    return rows.filter((row) => row.isCorrect).length / rows.length;
  };

  router.openapi(defineRoute({ ...staff, method: "get", path: "/sentinel", responses }), async (c) => {
    const rows = await f.db
      .select({ config: attempt.config })
      .from(attempt)
      .where(eq(attempt.membershipId, f.ownerMembershipId));
    return c.json({ note: rows[0]?.config }, 200);
  });
  router.openapi(defineRoute({ ...staff, method: "get", path: "/key", responses }), (c) =>
    c.json({ items: [{ favorite: true }] }, 200),
  );
  // Declara un permiso, pero sin `defineRoute` no lo aplica.
  router.openapi(
    createRoute({
      method: "get",
      path: "/platform",
      "x-auth": "module.write",
      "x-audience": "staff",
      responses,
    }),
    (c) => c.json({}, 200),
  );
  // Lectura abierta a la plataforma por su acción, pero fuera de la lista escrita.
  router.openapi(
    defineRoute({
      auth: { action: "module.read" },
      "x-audience": "staff",
      method: "get",
      path: "/unlisted",
      responses,
    }),
    (c) => c.json({}, 200),
  );
  router.openapi(
    defineRoute({
      ...staff,
      method: "get",
      path: "/item/{id}",
      request: { params: z.object({ id: z.string() }) },
      responses,
    }),
    (c) => c.json({}, 200),
  );
  router.openapi(defineRoute({ ...staff, method: "get", path: "/nothing", responses }), (c) =>
    c.json({}, 404),
  );
  router.openapi(
    defineRoute({ ...staff, method: "get", path: "/success", responses }),
    async (c) => c.json({ successRate: await successRate() }, 200),
  );
  router.openapi(
    defineRoute({
      method: "get",
      path: "/success-self",
      auth: "session",
      "x-audience": "self",
      responses,
    }),
    async (c) => c.json({ successRate: await successRate() }, 200),
  );

  // La fecha de acceso de alguien, con un nombre inocuo.
  router.openapi(defineRoute({ ...staff, method: "get", path: "/access", responses }), async (c) => {
    const rows = await f.db
      .select({ seen: membership.lastAccessOn })
      .from(membership)
      .where(eq(membership.id, f.ownerMembershipId));
    return c.json({ seen: rows[0]?.seen }, 200);
  });

  const app = appFor(f);
  app.route("/api/leak", router);
  return app;
}

// Cubre: CA-REG-05, CA-REG-11, CA-HOS-12, CA-HOS-13
describe("privacidad de las respuestas", () => {
  it("la aplicación real no tiene faltas", async () => {
    await withFixture(async (fixture) => {
      const faults = await checkPrivacy(appFor(fixture), {
        fixture,
        probes: PROBES,
        allowedKeys: ALLOWED_KEYS,
      });

      expect(faults).toEqual([]);

      // El comprobador no exige éxito en las rutas `self`: las sondas de práctica
      // tienen que haber escrito de verdad, y en los datos de quien llama.
      const other = fixture.otherResidentMembershipId;
      for (const table of [questionConfirmation, questionMark, studyCursor]) {
        const rows = await fixture.db.select().from(table).where(eq(table.membershipId, other));
        expect(rows).toHaveLength(1);
      }
      const attempts = await fixture.db
        .select()
        .from(attempt)
        .where(eq(attempt.membershipId, other));
      expect(attempts.length).toBeGreaterThan(0);
    });
  });

  it("detecta cada ruta que filtra", async () => {
    await withFixture(async (fixture) => {
      const faults = await checkPrivacy(leakingApp(fixture), {
        fixture,
        probes: PROBES,
        // Las excepciones no desactivan la prueba diferencial.
        allowedKeys: { "GET /api/leak/success": ["successRate"] },
      });

      expect(faults).toEqual(
        expect.arrayContaining([
          "sentinel tutor GET /api/leak/sentinel",
          "private-key tutor GET /api/leak/key",
          "platform platform GET /api/leak/platform",
          "platform platformView GET /api/leak/platform",
          "platform platformView GET /api/leak/unlisted",
          "no-probe - GET /api/leak/item/{id}",
          "ineffective-probe - GET /api/leak/nothing",
          "differential tutor GET /api/leak/success",
          "differential admin GET /api/leak/success",
          "differential resident2 GET /api/leak/success-self",
          "last-access tutor GET /api/leak/access",
        ]),
      );
    });
  });
});
