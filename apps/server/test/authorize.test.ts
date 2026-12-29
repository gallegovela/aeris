import type { Resource } from "@aeris/shared";
import { z } from "@hono/zod-openapi";
import { describe, expect, it, vi } from "vitest";
import { type AppDeps, createApp } from "../src/app.js";
import { createRouter, defineRoute } from "../src/http/route.js";
import { memberActor, platformActor, testResolver } from "./support/actors.js";

const responses = {
  200: { description: "ok", content: { "application/json": { schema: z.object({}) } } },
};

const RESOURCES: Record<string, Resource> = {
  propio: { hospitalId: "hospital-1", ownerMembershipId: "membership-resident" },
  ajeno: { hospitalId: "hospital-1", ownerMembershipId: "otra" },
  lejano: { hospitalId: "hospital-2" },
};

const resource = vi.fn(async (c: { req: { param: (name: string) => string | undefined } }) => {
  return RESOURCES[c.req.param("id") ?? ""] ?? null;
});

const actors = {
  resident: memberActor(),
  tutor: memberActor({ role: "tutor" }),
  pending: memberActor({ status: "pending" }),
  rejected: memberActor({ status: "rejected" }),
  suspended: memberActor({ status: "suspended" }),
  unchosen: { ...platformActor(), platformRoles: [], needsHospitalChoice: true },
  platform: platformActor(),
};

function testApp() {
  const router = createRouter();
  router.openapi(
    defineRoute({
      method: "get",
      path: "/item/{id}",
      auth: { action: "study.use", resource },
      "x-audience": "self",
      request: { params: z.object({ id: z.string() }) },
      responses,
    }),
    (c) => c.json({}, 200),
  );
  router.openapi(
    defineRoute({
      method: "post",
      path: "/write",
      auth: { action: "module.write" },
      "x-audience": "staff",
      // Sin `required`: lo fuerza `defineRoute`.
      request: { body: { content: { "application/json": { schema: z.object({ name: z.string() }) } } } },
      responses,
    }),
    (c) => c.json({}, 200),
  );
  router.openapi(
    defineRoute({ method: "get", path: "/session", auth: "session", "x-audience": "self", responses }),
    (c) => c.json({}, 200),
  );
  router.openapi(
    defineRoute({
      method: "get",
      path: "/boom",
      auth: "session",
      "x-audience": "self",
      responses,
    }),
    () => {
      throw new Error("detalle interno", { cause: { code: "23514", constraint: "hospital_min_admin" } });
    },
  );

  const app = createApp({
    db: {} as AppDeps["db"],
    checkDb: async () => true,
    checkStorage: async () => true,
    resolveActor: testResolver(actors),
    mailer: { sendMagicLink: async () => {} },
    appUrl: "http://localhost:3000",
  });
  app.route("/api/test", router);
  return app;
}

const app = testApp();

async function send(who: string | null, path: string, init: RequestInit = {}) {
  const headers = new Headers(init.headers);
  if (who) headers.set("x-test-actor", who);
  const response = await app.request(`/api/test${path}`, { ...init, headers });
  return { status: response.status, body: (await response.json()) as { error?: string } };
}

const post = (who: string | null, body: unknown) =>
  send(who, "/write", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });

// Cubre: CA-REG-06, CA-REG-11
describe("authorize", () => {
  it("permite al titular activo su recurso", async () => {
    expect((await send("resident", "/item/propio")).status).toBe(200);
  });

  it.each(["pending", "rejected", "suspended"])("un perfil %s recibe 403", async (who) => {
    const { status, body } = await send(who, "/item/propio");

    expect(status).toBe(403);
    expect(body.error).toBe("ProfileNotActive");
  });

  it("un recurso de otro hospital, ajeno o inexistente responde 404", async () => {
    for (const id of ["lejano", "ajeno", "nada"]) {
      const { status, body } = await send("resident", `/item/${id}`);
      expect(status).toBe(404);
      expect(body.error).toBe("NotFound");
    }
  });

  it("un rol sin permiso recibe 403", async () => {
    const { status, body } = await post("resident", { name: "x" });

    expect(status).toBe(403);
    expect(body.error).toBe("Forbidden");
    expect((await post("tutor", { name: "x" })).status).toBe(200);
  });

  it("sin hospital elegido recibe 409", async () => {
    const { status, body } = await send("unchosen", "/item/propio");

    expect(status).toBe(409);
    expect(body.error).toBe("NoActiveHospital");
  });

  it("platform_admin sin membresía recibe 403 en rutas de hospital", async () => {
    expect((await send("platform", "/item/propio")).status).toBe(403);
    expect((await post("platform", { name: "x" })).status).toBe(403);
    expect((await send("platform", "/session")).status).toBe(200);
  });

  it("sin actor responde 401 antes de validar y sin cargar el recurso", async () => {
    resource.mockClear();

    expect((await post(null, { name: 1 })).status).toBe(401);
    expect((await send(null, "/item/propio")).status).toBe(401);
    expect(resource).not.toHaveBeenCalled();
  });

  it("valida el cuerpo de una petición autorizada", async () => {
    const { status, body } = await post("tutor", { name: 1 });

    expect(status).toBe(422);
    expect(body.error).toBe("ValidationError");
  });

  it("sin Content-Type no se salta la validación del cuerpo", async () => {
    const { status, body } = await send("tutor", "/write", { method: "POST" });

    expect(status).toBe(422);
    expect(body.error).toBe("ValidationError");
  });

  it("un cuerpo sin Content-Type se rechaza antes del manejador", async () => {
    const { status, body } = await send("tutor", "/write", {
      method: "POST",
      body: new TextEncoder().encode('{"name":"x"}'),
    });

    expect(status).toBe(415);
    expect(body.error).toBe("BadRequest");
  });

  it("traduce el rechazo del disparador a LastAdmin", async () => {
    const { status, body } = await send("resident", "/boom");

    expect(status).toBe(409);
    expect(body.error).toBe("LastAdmin");
  });
});
