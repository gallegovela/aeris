import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { createPool } from "./client.js";
import { MigrationSkipped, runMigrations } from "./migrate.js";
import { withTempSchema } from "./testing/temp-schema.js";

const databaseUrl = process.env.DATABASE_URL ?? "";
const fromRoot = (path: string) => fileURLToPath(new URL(`../../../${path}`, import.meta.url));

/** Tablas de las secciones «Entidades» y «Datos privados» de `data-model.md`. */
function documentedTables(): string[] {
  const model = readFileSync(fromRoot("specs/plataforma/data-model.md"), "utf8");
  const sections = model.slice(model.indexOf("## Entidades"), model.indexOf("## RBAC"));
  return [...sections.matchAll(/^\| `([a-z_]+)` \|/gm)].map((match) => match[1] ?? "");
}

async function tablesOf(schema: string): Promise<string[]> {
  const pool = createPool(databaseUrl, schema);
  try {
    const result = await pool.query<{ table_name: string }>(
      "select table_name from information_schema.tables where table_schema = $1",
      [schema],
    );
    return result.rows.map((row) => row.table_name).sort();
  } finally {
    await pool.end();
  }
}

// Cubre: CA-PLAT-17
describe("migración inicial", () => {
  it("crea en un esquema vacío exactamente las tablas del modelo y se puede repetir", async () => {
    const documented = documentedTables();
    expect(documented).toHaveLength(32);

    await withTempSchema(async (schema) => {
      await runMigrations(databaseUrl, schema);
      await runMigrations(databaseUrl, schema);

      expect(await tablesOf(schema)).toEqual([...documented, "__drizzle_migrations"].sort());
    });
  });

  it("falla si Drizzle omitiría una migración más antigua que la última aplicada", async () => {
    const folder = mkdtempSync(join(tmpdir(), "aeris-migrations-"));
    try {
      cpSync(fromRoot("packages/db/migrations"), folder, { recursive: true });
      const journalPath = join(folder, "meta/_journal.json");
      const journal = JSON.parse(readFileSync(journalPath, "utf8")) as {
        entries: { idx: number; version: string; when: number; tag: string }[];
      };

      await withTempSchema(async (schema) => {
        await runMigrations(databaseUrl, schema, folder);

        writeFileSync(join(folder, "0002_late.sql"), 'CREATE TABLE "late" ("id" integer);\n');
        const first = journal.entries[0];
        if (!first) throw new Error("journal vacío");
        journal.entries.push({ ...first, idx: 2, when: first.when - 1, tag: "0002_late" });
        writeFileSync(journalPath, JSON.stringify(journal));

        await expect(runMigrations(databaseUrl, schema, folder)).rejects.toThrow(MigrationSkipped);
      });
    } finally {
      rmSync(folder, { recursive: true, force: true });
    }
  });
});
