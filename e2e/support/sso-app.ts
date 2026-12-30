// AERIS y un proveedor simulado en sitios distintos (localhost y 127.0.0.1), para
// probar en el navegador el acceso externo con sus cookies `SameSite=Lax`. Lo
// arranca `e2e/sso.spec.ts` sobre la base y el esquema del stack de pruebas.
import { createDb, createPool } from "@aeris/db";
import { serve } from "@hono/node-server";
import { createApp } from "../../apps/server/src/app.js";
import { createOidcProvider } from "../../apps/server/src/auth/oidc.js";
import { sessionResolver } from "../../apps/server/src/auth/session.js";
import { startFakeOidc } from "../../apps/server/test/support/oidc.js";

const CLIENT = { clientId: "cliente-ficticio", clientSecret: "secreto-ficticio" };
const APP_PORT = 3100;
const PROVIDER_PORT = 3101;

const fake = await startFakeOidc({ ...CLIENT, port: PROVIDER_PORT, interactive: true });
const pool = createPool(process.env.DATABASE_URL ?? "", process.env.DB_SCHEMA ?? "public");
const db = createDb(pool);

const app = createApp({
  db,
  resolveActor: sessionResolver({ db }),
  mailer: { sendMagicLink: async () => ({}), sendInvitation: async () => ({}) },
  appUrl: `http://localhost:${APP_PORT}`,
  providers: [
    createOidcProvider(
      {
        id: "pruebas",
        label: "Proveedor de pruebas",
        issuer: fake.issuer,
        scope: "openid email",
        pkce: true,
        nonce: true,
        ...CLIENT,
      },
      { allowInsecureIssuer: true },
    ),
  ],
  checkDb: async () => true,
  checkStorage: async () => true,
});

const server = serve({ fetch: app.fetch, port: APP_PORT });

for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.once(signal, () => {
    server.close();
    void Promise.allSettled([fake.close(), pool.end()]).finally(() => process.exit(0));
  });
}
