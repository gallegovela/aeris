import { createRoute, type OpenAPIHono, z } from "@hono/zod-openapi";
import { describe, expect, it } from "vitest";
import { type AppDeps, createApp } from "../src/app.js";
import { createRouter, defineRoute } from "../src/http/route.js";
import { memberActor, testResolver } from "./support/actors.js";
import { checkRoutes } from "./support/inventory.js";

const fakes: AppDeps = {
  db: {} as AppDeps["db"],
  checkDb: async () => true,
  checkStorage: async () => true,
  mailer: { sendMagicLink: async () => ({}), sendInvitation: async () => ({}) },
  appUrl: "http://localhost:3000",
};

const responses = {
  200: { description: "ok", content: { "application/json": { schema: z.object({}) } } },
};

const declared = defineRoute({
  method: "get",
  path: "/",
  auth: { action: "module.read" },
  "x-audience": "staff",
  responses,
});

function appWith(register: (app: OpenAPIHono) => void, deps: AppDeps = fakes): OpenAPIHono {
  const app = createApp(deps);
  register(app);
  return app;
}

// Cubre: CA-REG-15
describe("inventario de rutas", () => {
  it("la aplicación real no tiene faltas", async () => {
    expect(await checkRoutes(createApp(fakes))).toEqual([]);
  });

  it("admite una ruta declarada con defineRoute", async () => {
    const router = createRouter();
    router.openapi(declared, (c) => c.json({}, 200));

    expect(await checkRoutes(appWith((app) => app.route("/api/ok", router)))).toEqual([]);
  });

  it("detecta una ruta sin declarar", async () => {
    const faults = await checkRoutes(
      appWith((app) => app.get("/api/suelta/:id", (c) => c.json({}))),
    );

    expect(faults).toContain("GET /api/suelta/{id}: sin declarar");
  });

  it("detecta una ruta creada sin defineRoute", async () => {
    const router = createRouter();
    router.openapi(createRoute({ method: "get", path: "/", responses }), (c) => c.json({}, 200));

    const faults = await checkRoutes(appWith((app) => app.route("/api/cruda", router)));

    expect(faults).toContain("GET /api/cruda: sin declarar");
  });

  it("detecta una ruta oculta del contrato", async () => {
    const router = createRouter();
    router.openapi({ ...declared, hide: true }, (c) => c.json({}, 200));

    const faults = await checkRoutes(appWith((app) => app.route("/api/oculta", router)));

    expect(faults).toContain("GET /api/oculta: sin declarar");
  });

  it("detecta un middleware montado con router.use", async () => {
    const router = createRouter();
    router.use("*", async (_c, next) => next());
    router.openapi(declared, (c) => c.json({}, 200));

    const faults = await checkRoutes(appWith((app) => app.route("/api/mw", router)));

    expect(faults).toContain("ALL /api/mw/*: middleware fuera de la ruta");
  });

  it("detecta una ruta pública que no está en la lista", async () => {
    const router = createRouter();
    router.openapi(
      defineRoute({
        method: "get",
        path: "/",
        auth: "public",
        "x-audience": "public",
        responses,
      }),
      (c) => c.json({}, 200),
    );

    const faults = await checkRoutes(appWith((app) => app.route("/api/abierta", router)));

    expect(faults).toContain("GET /api/abierta: pública sin figurar en PUBLIC_ROUTES");
  });

  it("sin actor responde 401 aunque lleve cabeceras de suplantación", async () => {
    const router = createRouter();
    router.openapi(declared, (c) => c.json({}, 200));
    // Sin resolutor, como en `index.ts`.
    const app = appWith((target) => target.route("/api/ok", router));
    const headers = {
      "x-test-actor": "admin",
      "x-actor": "admin",
      authorization: "Bearer admin",
      cookie: "session=admin",
    };

    const response = await app.request("/api/ok", { headers });

    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({
      error: "Unauthenticated",
      message: "Inicia sesión para continuar.",
    });
    const resolved = appWith((target) => target.route("/api/ok", router), {
      ...fakes,
      resolveActor: testResolver({ admin: memberActor({ role: "admin" }) }),
    });
    expect((await resolved.request("/api/ok", { headers })).status).toBe(200);
  });

  it("publica el contrato con el permiso y la audiencia de cada ruta", async () => {
    const router = createRouter();
    router.openapi(declared, (c) => c.json({}, 200));

    const response = await appWith((app) => app.route("/api/ok", router)).request(
      "/api/openapi.json",
    );

    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      openapi: "3.0.0",
      paths: { "/api/ok": { get: { "x-auth": "module.read", "x-audience": "staff" } } },
    });
  });

  // Cubre: CA-REG-16
  it("rechaza una acción de lectura de plataforma en una ruta que no es GET", () => {
    for (const action of ["course.read", "module.read"] as const) {
      expect(() =>
        defineRoute({
          method: "post",
          path: "/",
          auth: { action },
          "x-audience": "staff",
          responses,
        }),
      ).toThrow(Error);
    }
  });

  it("rechaza al definir un permiso y una audiencia incoherentes", () => {
    const base = { method: "get", path: "/", responses } as const;
    const invalid = [
      { auth: "public", "x-audience": "staff" },
      { auth: "session", "x-audience": "public" },
      { auth: "session", "x-audience": "platform" },
      { auth: { action: "hospital.manage" }, "x-audience": "staff" },
      { auth: { action: "module.read" }, "x-audience": "platform" },
    ] as const;

    for (const declaration of invalid) {
      expect(() => defineRoute({ ...base, ...declaration })).toThrow(Error);
    }
    expect(() =>
      defineRoute({ ...base, auth: { action: "hospital.manage" }, "x-audience": "platform" }),
    ).not.toThrow();
  });
});
