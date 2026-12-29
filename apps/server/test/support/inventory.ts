// Inventario de rutas (RF-REG-12): devuelve las rutas de `/api` mal declaradas.
import { PERMISSIONS } from "@aeris/shared";
import type { OpenAPIHono } from "@hono/zod-openapi";
import { PUBLIC_ROUTES } from "../../src/http/route.js";

const METHODS = ["get", "put", "post", "delete", "options", "head", "patch", "trace"] as const;
const AUDIENCES = ["public", "self", "staff", "platform"];
const UUID = "00000000-0000-7000-8000-000000000000";

export interface Operation {
  method: string;
  path: string;
  auth: unknown;
  audience: unknown;
  hasBody: boolean;
}

export function listOperations(app: OpenAPIHono): Operation[] {
  const document = app.getOpenAPIDocument({
    openapi: "3.0.0",
    info: { title: "AERIS API", version: "1" },
  });
  return Object.entries(document.paths).flatMap(([path, item]) =>
    METHODS.flatMap((method) => {
      const operation = item[method];
      if (!operation) return [];
      return [
        {
          method: method.toUpperCase(),
          path,
          auth: operation["x-auth"],
          audience: operation["x-audience"],
          hasBody: operation.requestBody !== undefined,
        },
      ];
    }),
  );
}

const isValidAuth = (auth: unknown) =>
  typeof auth === "string" && (auth === "public" || auth === "session" || auth in PERMISSIONS);

export async function checkRoutes(app: OpenAPIHono): Promise<string[]> {
  const faults = new Set<string>();
  const operations = new Map(listOperations(app).map((op) => [`${op.method} ${op.path}`, op]));
  const isPublic = (key: string) => (PUBLIC_ROUTES as readonly string[]).includes(key);

  for (const route of app.routes) {
    if (route.path !== "/api" && !route.path.startsWith("/api/")) continue;
    const path = route.path.replaceAll(/:([^/]+)/g, "{$1}");
    const key = `${route.method} ${path}`;

    if (route.method === "ALL") {
      if (route.path !== "/api/*") faults.add(`${key}: middleware fuera de la ruta`);
      continue;
    }
    if (isPublic(key)) continue;
    const operation = operations.get(key);
    if (
      !operation ||
      !isValidAuth(operation.auth) ||
      !AUDIENCES.includes(operation.audience as string)
    ) {
      faults.add(`${key}: sin declarar`);
    }
  }

  for (const [key, operation] of operations) {
    if (isPublic(key)) continue;
    if (operation.auth === "public") {
      faults.add(`${key}: pública sin figurar en PUBLIC_ROUTES`);
      continue;
    }
    const response = await app.request(operation.path.replaceAll(/\{[^}]+\}/g, UUID), {
      method: operation.method,
    });
    if (response.status !== 401) faults.add(`${key}: responde ${response.status} sin actor`);
  }

  return [...faults];
}
