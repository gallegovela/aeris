import { fileURLToPath } from "node:url";
import { serveStatic } from "@hono/node-server/serve-static";
import type { OpenAPIHono } from "@hono/zod-openapi";
import type { AppDeps } from "./app.js";

// Vale tanto desde `src/` como desde `dist/`.
const webDist = fileURLToPath(new URL("../../web/dist", import.meta.url));

export function registerRoutes(app: OpenAPIHono, deps: AppDeps): void {
  // Routers de módulo: una línea por módulo, p. ej. app.route("/api/<modulo>", router),
  // con rutas de `defineRoute`. Aún no hay ninguno que use `deps`.
  void deps;

  const assets = serveStatic({ root: webDist });
  const index = serveStatic({ root: webDist, path: "index.html" });
  const isApi = (path: string) => path === "/api" || path.startsWith("/api/");

  app.get("*", (c, next) => (isApi(c.req.path) ? next() : assets(c, next)));
  app.get("*", (c, next) => (isApi(c.req.path) ? next() : index(c, next)));
}
