// Activación de proveedores por configuración, con la imagen `runtime`. Solo se
// arranca: ninguna petición llega a Google ni a LinkedIn.
import { spawn } from "node:child_process";
import { once } from "node:events";
import { describe, expect, it } from "vitest";
import { withTempSchema } from "../../../packages/db/src/testing/temp-schema.js";
import { runtimePath } from "./runtime.js";
import { closedPort } from "./support/smtp.js";

async function health(base: string): Promise<number | null> {
  try {
    return (await fetch(`${base}/api/health`)).status;
  } catch {
    return null;
  }
}

// Cubre: CA-AUT-33
describe("arranque según las credenciales de cada proveedor", () => {
  it("con solo las de Google arranca, lista Google y LinkedIn da 404", async () => {
    await withTempSchema(async (schema) => {
      const port = await closedPort();
      const base = `http://127.0.0.1:${port}`;
      const child = spawn(process.execPath, [runtimePath("apps/server/dist/index.js")], {
        cwd: runtimePath(""),
        env: {
          ...process.env,
          NODE_ENV: "production",
          DB_SCHEMA: schema,
          PORT: String(port),
          OIDC_GOOGLE_CLIENT_ID: "cliente-ficticio",
          OIDC_GOOGLE_CLIENT_SECRET: "secreto-ficticio",
          OIDC_LINKEDIN_CLIENT_ID: "cliente-incompleto",
          OIDC_LINKEDIN_CLIENT_SECRET: "",
        },
      });
      let output = "";
      child.stdout.on("data", (chunk: Buffer) => (output += chunk.toString()));
      child.stderr.on("data", (chunk: Buffer) => (output += chunk.toString()));
      const exited = once(child, "exit");
      try {
        await expect.poll(() => health(base), { timeout: 80_000, interval: 500 }).toBe(200);

        const listed = await fetch(`${base}/api/auth/providers`);
        expect(await listed.json()).toEqual({ providers: [{ id: "google", label: "Google" }] });
        for (const route of ["start", "callback"]) {
          const response = await fetch(`${base}/api/auth/oidc/linkedin/${route}`, {
            redirect: "manual",
          });
          expect(response.status).toBe(404);
        }

        await expect.poll(() => output).toContain('"event":"sso.incomplete_config"');
        expect(output).toContain('"event":"sso.config","providers":["google"]');
        expect(output).toContain('"missing":"OIDC_LINKEDIN_CLIENT_SECRET"');
        for (const secret of ["secreto-ficticio", "cliente-incompleto"]) {
          expect(output).not.toContain(secret);
        }
      } finally {
        child.kill("SIGTERM");
        await exited;
      }
    });
  });
});
