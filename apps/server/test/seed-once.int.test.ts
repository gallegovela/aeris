import { spawnSync } from "node:child_process";
import { createPool } from "@aeris/db";
import { describe, expect, it } from "vitest";
import { withTempSchema } from "../../../packages/db/src/testing/temp-schema.js";
import { runtimePath } from "./runtime.js";

const databaseUrl = process.env.DATABASE_URL ?? "";

function run(cli: "migrate" | "seed", schema: string, env: Record<string, string> = {}) {
  return spawnSync(process.execPath, [runtimePath(`packages/db/dist/cli/${cli}.js`)], {
    cwd: runtimePath(""),
    encoding: "utf8",
    env: {
      PATH: process.env.PATH ?? "",
      NODE_ENV: "production",
      DATABASE_URL: databaseUrl,
      DB_SCHEMA: schema,
      ...env,
    },
  });
}

async function contents(schema: string) {
  const pool = createPool(databaseUrl, schema);
  try {
    const rows = async (query: string) => (await pool.query<Record<string, unknown>>(query)).rows;
    return {
      hospitals: await rows("select slug, name from hospital"),
      accounts: (await rows("select email from account order by email")).map((row) => row.email),
      memberships: await rows("select is_admin, status from membership"),
      courses: (await rows("select name from course order by position")).map((row) => row.name),
      platform: await rows("select role from platform_role_assignment"),
      modules: (await rows("select id from module")).length,
      questions: (await rows("select id from question")).length,
    };
  } finally {
    await pool.end();
  }
}

const first = {
  SEED_HOSPITAL_ADMINS: "uno@valme.example, Dos@valme.example",
  PLATFORM_BOOTSTRAP_EMAIL: "plataforma@aeris.example",
};

// Cubre: CA-PLAT-21
describe("seed de producción en la imagen runtime", () => {
  it("crea solo Valme, sus administradores y la plataforma, y una sola vez", async () => {
    await withTempSchema(async (schema) => {
      expect(run("migrate", schema).status).toBe(0);

      const created = run("seed", schema, first);
      expect(created.stdout).toBe("OK: hospital created, plataforma created\n");
      expect(created.status).toBe(0);

      const expected = {
        hospitals: [{ slug: "valme", name: "Hospital Universitario de Valme" }],
        accounts: ["dos@valme.example", "plataforma@aeris.example", "uno@valme.example"],
        memberships: [
          { is_admin: true, status: "active" },
          { is_admin: true, status: "active" },
        ],
        courses: ["R1", "R2", "R3", "R4", "R5"],
        platform: [{ role: "platform_admin" }],
        modules: 0,
        questions: 0,
      };
      expect(await contents(schema)).toEqual(expected);

      const again = run("seed", schema, {
        SEED_HOSPITAL_ADMINS: "otro@valme.example",
        PLATFORM_BOOTSTRAP_EMAIL: "otra@aeris.example",
      });
      expect(again.stdout).toBe("OK: hospital exists, plataforma exists\n");
      expect(again.status).toBe(0);
      expect(await contents(schema)).toEqual(expected);
    });
  });

  it.each([
    ["Falta SEED_HOSPITAL_ADMINS", { PLATFORM_BOOTSTRAP_EMAIL: first.PLATFORM_BOOTSTRAP_EMAIL }],
    ["Falta PLATFORM_BOOTSTRAP_EMAIL", { SEED_HOSPITAL_ADMINS: first.SEED_HOSPITAL_ADMINS }],
    ["Correo no válido en SEED_HOSPITAL_ADMINS", { ...first, SEED_HOSPITAL_ADMINS: "sin-arroba" }],
  ])("con %s sale 1 y no escribe nada", async (message, env) => {
    await withTempSchema(async (schema) => {
      expect(run("migrate", schema).status).toBe(0);

      const result = run("seed", schema, env);

      expect(result.status).toBe(1);
      expect(result.stderr).toBe(`${message}\n`);
      expect(await contents(schema)).toMatchObject({ hospitals: [], accounts: [], platform: [] });
    });
  });
});
