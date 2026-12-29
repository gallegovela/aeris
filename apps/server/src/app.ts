import { Hono } from "hono";
import { registerHealth, type HealthDeps } from "./health.js";
import { logger } from "./logger.js";
import { registerRoutes } from "./routes.js";

export function createApp(deps: HealthDeps): Hono {
  const app = new Hono();

  app.use("*", async (c, next) => {
    await next();
    c.header("X-Robots-Tag", "noindex, nofollow");
    // Sin cabeceras, cuerpos ni cadena de consulta: pueden llevar datos personales o tokens.
    logger.info({ method: c.req.method, path: c.req.path, status: c.res.status });
  });

  app.onError((error, c) => {
    logger.error({ error: error.name, path: c.req.path });
    return c.json({ error: "InternalError" }, 500);
  });

  registerHealth(app, deps);
  registerRoutes(app);

  return app;
}
