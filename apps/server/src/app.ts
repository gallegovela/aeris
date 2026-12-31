import type { createDb } from "@aeris/db";
import { OpenAPIHono } from "@hono/zod-openapi";
import type { Hono } from "hono";
import type { Mailer } from "./auth/mailer.js";
import type { ExternalProvider } from "./auth/oidc.js";
import type { ImageReadPolicies } from "./files/read-policies.js";
import type { FileStorage } from "./files/storage.js";
import { registerHealth, type HealthDeps } from "./health.js";
import { actorContext, type ActorResolver } from "./http/authorize.js";
import { handleError } from "./http/errors.js";
import { originGuard } from "./http/origin.js";
import { logger } from "./logger.js";
import { registerRoutes } from "./routes.js";

export interface AppDeps extends HealthDeps {
  db: ReturnType<typeof createDb>;
  /** Cargará el actor desde la sesión; sin él, toda petición es anónima. */
  resolveActor?: ActorResolver;
  mailer: Mailer;
  appUrl: string;
  /** Valores de `SMTP_URL` que no pueden aparecer en el registro. */
  smtpSecrets?: readonly string[];
  /** `SMTP_URL` ilegible: los errores de envío se registran sin texto. */
  smtpUnreliable?: boolean;
  /** Proveedores de acceso externos activos; por defecto, ninguno. */
  providers?: readonly ExternalProvider[];
  /** Reloj inyectable. */
  now?: () => Date;
  /** Almacén y clave de los ficheros; sin él, toda operación del almacén falla. */
  files?: {
    storage: FileStorage;
    encryptionKey: Buffer | null;
    imageReadPolicies?: ImageReadPolicies;
  };
}

const noActor: ActorResolver = async () => null;

export function createApp(deps: AppDeps): OpenAPIHono {
  const app = new OpenAPIHono();

  app.use("*", async (c, next) => {
    await next();
    c.header("X-Robots-Tag", "noindex, nofollow");
    c.header("Referrer-Policy", "no-referrer");
    // Sin cabeceras, cuerpos ni cadena de consulta: pueden llevar datos personales o tokens.
    logger.info({ method: c.req.method, path: c.req.path, status: c.res.status });
  });

  app.onError(handleError);

  // Antes que el actor: cargar la sesión no debe afectar a la salud.
  // `OpenAPIHono` es un `Hono`; solo difiere el tipo genérico del entorno.
  registerHealth(app as Hono, deps);
  app.use("/api/*", originGuard(deps.appUrl));
  app.use("/api/*", actorContext(deps.resolveActor ?? noActor));
  app.doc("/api/openapi.json", { openapi: "3.0.0", info: { title: "AERIS API", version: "1" } });
  registerRoutes(app, deps);

  return app;
}
