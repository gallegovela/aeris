import { healthResponseSchema } from "@aeris/shared";
import { describe, expect, it } from "vitest";
import { type AppDeps, createApp } from "./app.js";

// Estas rutas no consultan la base de datos.
const db = {} as AppDeps["db"];
const up = async () => true;
const down = async (): Promise<boolean> => {
  throw new Error("detalle interno que no debe salir");
};

const access = {
  mailer: { sendMagicLink: async () => ({}), sendInvitation: async () => ({}) },
  appUrl: "http://localhost:3000",
};

async function health(checkDb: () => Promise<boolean>, checkStorage: () => Promise<boolean>) {
  const app = createApp({ db, checkDb, checkStorage, ...access });
  const response = await app.request("/api/health");
  return { response, body: healthResponseSchema.parse(await response.json()) };
}

// Cubre: CA-PLAT-11
describe("GET /api/health", () => {
  it("responde 200 con la base de datos y el almacén arriba", async () => {
    const { response, body } = await health(up, up);

    expect(response.status).toBe(200);
    expect(body).toEqual({ status: "ok", db: "up", storage: "up" });
    expect(response.headers.get("X-Robots-Tag")).toBe("noindex, nofollow");
  });

  it("responde 503 con la base de datos caída", async () => {
    const { response, body } = await health(down, up);

    expect(response.status).toBe(503);
    expect(body).toEqual({ status: "degraded", db: "down", storage: "up" });
  });

  it("responde 503 con el almacén caído", async () => {
    const { response, body } = await health(up, async () => false);

    expect(response.status).toBe(503);
    expect(body).toEqual({ status: "degraded", db: "up", storage: "down" });
  });

  it("no sirve la SPA en rutas desconocidas de la API", async () => {
    const app = createApp({ db, checkDb: up, checkStorage: up, ...access });

    const response = await app.request("/api/no-existe");

    expect(response.status).toBe(404);
  });
});
