import { createDb, createPool, describeError, runMigrations } from "@aeris/db";
import { serve } from "@hono/node-server";
import { createApp } from "./app.js";
import { checkMail, describeSmtpUrl, smtpSecrets } from "./auth/mail-log.js";
import { createMailer } from "./auth/mailer.js";
import { createOidcProvider } from "./auth/oidc.js";
import { sessionResolver } from "./auth/session.js";
import { loadConfig } from "./config.js";
import { createS3Storage } from "./files/storage.js";
import { logger } from "./logger.js";

const config = loadConfig(process.env);

// Se migra antes de abrir el puerto: si falla, el despliegue falla (CA-PLAT-23).
try {
  await runMigrations(config.databaseUrl, config.dbSchema);
} catch (error) {
  const { code, message } = describeError(error);
  logger.error({ code, error: message }, "no se han podido aplicar las migraciones");
  process.exit(1);
}

const pool = createPool(config.databaseUrl, config.dbSchema);
// Sin este manejador, un error en una conexión inactiva detendría el proceso.
pool.on("error", (error) => logger.error({ error: error.name }, "error del pool de base de datos"));

const storage = createS3Storage({
  endpoint: config.s3Endpoint,
  region: config.s3Region,
  bucket: config.s3Bucket,
  accessKeyId: config.s3AccessKeyId,
  secretAccessKey: config.s3SecretAccessKey,
});
// Sin clave solo fallan los justificantes. El valor nunca se registra.
if (config.fileEncKeyStatus !== "ok") {
  logger.warn(
    { event: `files.key_${config.fileEncKeyStatus}` },
    "sin clave de cifrado: no se pueden guardar ni abrir justificantes",
  );
}

const db = createDb(pool);

const mailer = createMailer({ smtpUrl: config.smtpUrl, from: config.mailFrom });

const app = createApp({
  db,
  resolveActor: sessionResolver({ db }),
  mailer,
  appUrl: config.appUrl,
  smtpSecrets: smtpSecrets(config.smtpUrl),
  smtpUnreliable: !describeSmtpUrl(config.smtpUrl).parsed,
  providers: config.oidc.providers.map((provider) => createOidcProvider(provider)),
  checkDb: async () => {
    await pool.query("select 1");
    return true;
  },
  checkStorage: () => storage.ping(),
  files: { storage, encryptionKey: config.fileEncKey },
});

const server = serve({ fetch: app.fetch, port: config.port });
logger.info({ port: config.port }, "servidor iniciado");
logger.info(
  { event: "sso.config", providers: config.oidc.providers.map((provider) => provider.id) },
  "proveedores de acceso externos",
);
for (const { provider, missing } of config.oidc.incomplete) {
  logger.warn(
    { event: "sso.incomplete_config", provider, missing },
    "proveedor desactivado: falta configuración",
  );
}
// Sin esperarlo: un fallo del correo no impide arrancar ni afecta a la salud.
void checkMail({ mailer, smtpUrl: config.smtpUrl, appUrl: config.appUrl });

// Como PID 1 del contenedor, Node no termina solo al recibir la señal.
for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.once(signal, () => {
    server.close();
    void pool.end().finally(() => process.exit(0));
  });
}
