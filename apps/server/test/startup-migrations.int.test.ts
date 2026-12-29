import { spawn } from "node:child_process";
import { once } from "node:events";
import { createServer, type AddressInfo } from "node:net";
import { setTimeout as sleep } from "node:timers/promises";
import { createPool } from "@aeris/db";
import { describe, expect, it } from "vitest";
import { withTempSchema } from "../../../packages/db/src/testing/temp-schema.js";
import { runtimePath } from "./runtime.js";

const databaseUrl = process.env.DATABASE_URL ?? "";

async function freePort(): Promise<number> {
  const server = createServer().listen(0);
  await once(server, "listening");
  const { port } = server.address() as AddressInfo;
  server.close();
  return port;
}

function startApp(schema: string, port: number) {
  const child = spawn(process.execPath, [runtimePath("apps/server/dist/index.js")], {
    cwd: runtimePath(""),
    env: { ...process.env, NODE_ENV: "production", DB_SCHEMA: schema, PORT: String(port) },
  });
  let output = "";
  child.stdout.on("data", (chunk: Buffer) => (output += chunk.toString()));
  child.stderr.on("data", (chunk: Buffer) => (output += chunk.toString()));
  const exited = once(child, "exit").then(([code]) => code as number | null);
  return { child, exited, output: () => output };
}

/** Estado de `/api/health`, o `null` si el puerto no responde. */
async function health(port: number): Promise<number | null> {
  try {
    const response = await fetch(`http://127.0.0.1:${port}/api/health`);
    return response.status;
  } catch {
    return null;
  }
}

async function tablesOf(pool: ReturnType<typeof createPool>, schema: string) {
  const result = await pool.query<{ table_name: string }>(
    "select table_name from information_schema.tables where table_schema = $1",
    [schema],
  );
  return result.rows.map((row) => row.table_name).sort();
}

// Cubre: CA-PLAT-23
describe("migración al arrancar", () => {
  it("no responde hasta que las migraciones están aplicadas", async () => {
    await withTempSchema(async (schema) => {
      const pool = createPool(databaseUrl);
      const lock = await pool.connect();
      const key = `aeris:migrate:${schema}`;
      const port = await freePort();
      let app: ReturnType<typeof startApp> | undefined;
      try {
        await lock.query("select pg_advisory_lock(hashtextextended($1, 0))", [key]);
        app = startApp(schema, port);
        await sleep(4000);
        expect(await health(port)).toBeNull();
        expect(app.child.exitCode).toBeNull();

        await lock.query("select pg_advisory_unlock(hashtextextended($1, 0))", [key]);
        let status: number | null = null;
        for (let i = 0; i < 120 && status !== 200; i += 1) {
          await sleep(500);
          status = await health(port);
        }
        expect(status).toBe(200);
        expect(await tablesOf(pool, schema)).toContain("hospital");
      } finally {
        app?.child.kill("SIGTERM");
        await app?.exited;
        lock.release();
        await pool.end();
      }
    });
  });

  it("si la migración falla sale con error sin abrir el puerto", async () => {
    await withTempSchema(async (schema) => {
      const pool = createPool(databaseUrl);
      try {
        await pool.query(`create schema "${schema}"`);
        await pool.query(`create table "${schema}".hospital (id integer)`);

        const port = await freePort();
        const app = startApp(schema, port);
        const responses: (number | null)[] = [];
        while (app.child.exitCode === null) {
          responses.push(await health(port));
          await sleep(100);
        }

        expect(await app.exited).toBe(1);
        expect(responses.every((status) => status === null)).toBe(true);
        expect(app.output()).toContain("no se han podido aplicar las migraciones");
        expect(app.output()).not.toContain(databaseUrl);
        expect(await tablesOf(pool, schema)).toEqual(["__drizzle_migrations", "hospital"]);
        const applied = await pool.query(`select 1 from "${schema}".__drizzle_migrations`);
        expect(applied.rowCount).toBe(0);
      } finally {
        await pool.end();
      }
    });
  });
});
