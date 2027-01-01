import { fileURLToPath } from "node:url";
import { serveStatic } from "@hono/node-server/serve-static";
import type { OpenAPIHono } from "@hono/zod-openapi";
import { achievementRoutes } from "./achievements/achievements.routes.js";
import type { AppDeps } from "./app.js";
import { authRoutes } from "./auth/auth.routes.js";
import { courseRoutes } from "./courses/courses.routes.js";
import { dashboardRoutes } from "./dashboard/dashboard.routes.js";
import { oidcRoutes } from "./auth/oidc.routes.js";
import { casesRoutes } from "./clinical-cases/cases.routes.js";
import { fileRoutes } from "./files/files.routes.js";
import { libraryRoutes } from "./library/library.routes.js";
import { meRoutes } from "./me/me.routes.js";
import { moduleRoutes } from "./modules/modules.routes.js";
import { practiceRoutes } from "./practice/practice.routes.js";
import { questionBankRoutes } from "./question-bank/question-bank.routes.js";

// Vale tanto desde `src/` como desde `dist/`.
const webDist = fileURLToPath(new URL("../../web/dist", import.meta.url));

export function registerRoutes(app: OpenAPIHono, deps: AppDeps): void {
  // Routers de módulo: una línea por módulo, con rutas de `defineRoute`.
  app.route("/api", authRoutes(deps));
  app.route("/api", oidcRoutes(deps));
  app.route("/api", meRoutes(deps));
  app.route("/api", courseRoutes(deps));
  app.route("/api", fileRoutes(deps));
  app.route("/api", moduleRoutes(deps));
  app.route("/api", questionBankRoutes(deps));
  app.route("/api", practiceRoutes(deps));
  app.route("/api", dashboardRoutes(deps));
  app.route("/api", libraryRoutes(deps));
  app.route("/api", casesRoutes(deps));
  app.route("/api", achievementRoutes(deps));

  const assets = serveStatic({ root: webDist });
  const index = serveStatic({ root: webDist, path: "index.html" });
  const isApi = (path: string) => path === "/api" || path.startsWith("/api/");

  app.get("*", (c, next) => (isApi(c.req.path) ? next() : assets(c, next)));
  app.get("*", (c, next) => (isApi(c.req.path) ? next() : index(c, next)));
}
