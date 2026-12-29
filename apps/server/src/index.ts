import { createDb, createPool, describeError, runMigrations } from "@aeris/db";
import { HeadBucketCommand, S3Client } from "@aws-sdk/client-s3";
import { serve } from "@hono/node-server";
import { createApp } from "./app.js";
import { createMailer } from "./auth/mailer.js";
import { sessionResolver } from "./auth/session.js";
import { loadConfig } from "./config.js";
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

const s3 = new S3Client({
  endpoint: config.s3Endpoint,
  region: config.s3Region,
  forcePathStyle: true,
  credentials: {
    accessKeyId: config.s3AccessKeyId,
    secretAccessKey: config.s3SecretAccessKey,
  },
});

const db = createDb(pool);

const app = createApp({
  db,
  resolveActor: sessionResolver({ db }),
  mailer: createMailer({ smtpUrl: config.smtpUrl, from: config.mailFrom }),
  appUrl: config.appUrl,
  checkDb: async () => {
    await pool.query("select 1");
    return true;
  },
  checkStorage: async () => {
    await s3.send(new HeadBucketCommand({ Bucket: config.s3Bucket }));
    return true;
  },
});

const server = serve({ fetch: app.fetch, port: config.port });
logger.info({ port: config.port }, "servidor iniciado");

// Como PID 1 del contenedor, Node no termina solo al recibir la señal.
for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.once(signal, () => {
    server.close();
    void pool.end().finally(() => process.exit(0));
  });
}
