import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { createPool, runMigrations, uuidv7 } from "@aeris/db";
import { describe, expect, it } from "vitest";
import { dropTestSchema } from "../../../packages/db/src/testing/drop-schema.js";
import { withTempSchema } from "../../../packages/db/src/testing/temp-schema.js";
import { loadConfig } from "../src/config.js";

const databaseUrl = process.env.DATABASE_URL ?? "";

/** Copia de las migraciones con una de más, como una rama sin fusionar. */
function branchMigrations(): string {
  const folder = mkdtempSync(join(tmpdir(), "aeris-branch-"));
  cpSync(fileURLToPath(new URL("../../../packages/db/migrations", import.meta.url)), folder, {
    recursive: true,
  });
  const journalPath = join(folder, "meta/_journal.json");
  const journal = JSON.parse(readFileSync(journalPath, "utf8")) as {
    entries: { idx: number; version: string; when: number; tag: string }[];
  };
  const last = journal.entries.at(-1);
  if (!last) throw new Error("journal vacío");
  journal.entries.push({ ...last, idx: last.idx + 1, when: last.when + 1, tag: "9999_extra" });
  writeFileSync(journalPath, JSON.stringify(journal));
  writeFileSync(join(folder, "9999_extra.sql"), 'CREATE TABLE "extra_run" ("id" integer);\n');
  return folder;
}

async function objectsOf(schema: string) {
  const pool = createPool(databaseUrl, schema);
  try {
    const names = async (query: string) =>
      (await pool.query<{ name: string }>(query, [schema])).rows.map((row) => row.name).sort();
    return {
      tables: await names(
        "select table_name as name from information_schema.tables where table_schema = $1",
      ),
      functions: await names(
        `select p.proname as name from pg_proc p join pg_namespace n on n.oid = p.pronamespace
         where n.nspname = $1`,
      ),
      triggers: await names(
        `select t.tgname as name from pg_trigger t join pg_class c on c.oid = t.tgrelid
         join pg_namespace n on n.oid = c.relnamespace
         where n.nspname = $1 and not t.tgisinternal`,
      ),
    };
  } finally {
    await pool.end();
  }
}

// Cubre: CA-PLAT-22
describe("ejecuciones simultáneas", () => {
  it("dos esquemas con migraciones distintas no se ven y al terminar no queda nada", async () => {
    const folder = branchMigrations();
    const schemas: string[] = [];
    try {
      await withTempSchema(async (one) => {
        await withTempSchema(async (two) => {
          schemas.push(one, two);
          await Promise.all([
            runMigrations(databaseUrl, one),
            runMigrations(databaseUrl, two, folder),
          ]);

          const first = await objectsOf(one);
          const second = await objectsOf(two);
          for (const objects of [first, second]) {
            expect(objects.tables).toEqual(
              expect.arrayContaining(["hospital", "membership", "__drizzle_migrations"]),
            );
            expect(objects.functions).toEqual([
              "assert_admin_not_resident",
              "assert_hospital_has_admin",
            ]);
            expect(objects.triggers).toEqual([
              "enrollment_admin_not_resident",
              "hospital_min_admin",
              "membership_admin_not_resident",
              "membership_min_admin",
            ]);
          }
          expect(first.tables).not.toContain("extra_run");
          expect(second.tables).toContain("extra_run");

          const poolOne = createPool(databaseUrl, one);
          const poolTwo = createPool(databaseUrl, two);
          try {
            await poolOne.query(
              "insert into rate_limit (key, window_start, count) values ('k', now(), 1)",
            );
            expect((await poolTwo.query("select 1 from rate_limit")).rowCount).toBe(0);

            for (const pool of [poolOne, poolTwo]) {
              await expect(
                pool.query("insert into hospital (id, name, slug) values ($1, 'H', 'h')", [
                  uuidv7(),
                ]),
              ).rejects.toMatchObject({ constraint: "hospital_min_admin" });
            }
          } finally {
            await Promise.all([poolOne.end(), poolTwo.end()]);
          }
        });
      });
    } finally {
      rmSync(folder, { recursive: true, force: true });
    }

    const pool = createPool(databaseUrl);
    try {
      const left = await pool.query("select 1 from pg_namespace where nspname = any($1)", [schemas]);
      expect(schemas).toHaveLength(2);
      expect(left.rowCount).toBe(0);
    } finally {
      await pool.end();
    }
  });

  it("solo se borran esquemas de pruebas", async () => {
    for (const schema of ["public", "t_1", 'x"; drop schema public; --']) {
      await expect(dropTestSchema(databaseUrl, schema)).rejects.toThrow("Solo se borran");
    }
  });

  it("la configuración usa public por defecto y rechaza un DB_SCHEMA vacío o no válido", () => {
    const env: NodeJS.ProcessEnv = {
      ...process.env,
      APP_URL: "http://aeris-web:3000",
      SMTP_URL: "smtp://aeris-mailpit:1025",
      MAIL_FROM: "AERIS <no-responder@aeris.example>",
    };
    delete env.DB_SCHEMA;

    expect(loadConfig(env).dbSchema).toBe("public");
    for (const DB_SCHEMA of ["", "Mal Nombre", "a;b"]) {
      expect(() => loadConfig({ ...env, DB_SCHEMA })).toThrow("Configuración no válida: DB_SCHEMA");
    }
  });
});
