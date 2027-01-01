import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import type pg from "pg";
import { describe, expect, it } from "vitest";
import { createPool } from "./client.js";
import { uuidv7 } from "./id.js";
import { runMigrations } from "./migrate.js";
import { withTempSchema } from "./testing/temp-schema.js";

const databaseUrl = process.env.DATABASE_URL ?? "";
const migrations = fileURLToPath(new URL("../migrations", import.meta.url));

/**
 * Copia de las migraciones anteriores a la que añade `clinical_case.published`.
 * Se corta por el nombre: los números cambian al regenerar.
 */
function previousMigrations(folder: string): void {
  cpSync(migrations, folder, { recursive: true });
  const path = join(folder, "meta/_journal.json");
  const journal = JSON.parse(readFileSync(path, "utf8")) as { entries: { tag: string }[] };
  const cut = journal.entries.findIndex((e) => e.tag.endsWith("case_published"));
  expect(cut).toBeGreaterThan(0);
  journal.entries = journal.entries.slice(0, cut);
  writeFileSync(path, JSON.stringify(journal));
}

/** Un caso publicado y otro en borrador, con el esquema anterior. */
async function seedPrevious(pool: pg.Pool) {
  const hospitalId = uuidv7();
  const itineraryId = uuidv7();
  const moduleId = uuidv7();
  const published = uuidv7();
  const draft = uuidv7();

  const client = await pool.connect();
  try {
    await client.query("begin");
    await client.query("insert into hospital (id, name, slug) values ($1, 'H', 'h')", [
      hospitalId,
    ]);
    // Un hospital no puede quedarse sin administrador.
    for (const name of ["admin1", "admin2"]) {
      const accountId = uuidv7();
      await client.query("insert into account (id, email) values ($1, $2)", [
        accountId,
        `${name}@fixture.example`,
      ]);
      await client.query(
        `insert into membership (id, hospital_id, account_id, alias, is_admin, status)
         values ($1, $2, $3, $4, true, 'active')`,
        [uuidv7(), hospitalId, accountId, name],
      );
    }
    await client.query("insert into itinerary (id, hospital_id, name) values ($1, $2, 'I')", [
      itineraryId,
      hospitalId,
    ]);
    await client.query(
      "insert into module (id, hospital_id, itinerary_id, name, cover) values ($1, $2, $3, 'M', 1)",
      [moduleId, hospitalId, itineraryId],
    );
    for (const [caseId, isPublished] of [
      [published, true],
      [draft, false],
    ] as const) {
      const versionId = uuidv7();
      await client.query(
        "insert into clinical_case (id, hospital_id, module_id) values ($1, $2, $3)",
        [caseId, hospitalId, moduleId],
      );
      await client.query(
        `insert into clinical_case_version
           (id, hospital_id, case_id, version, title, body, options, reference_option,
            explanation, published)
         values ($1, $2, $3, 1, 'Caso ficticio', 'Texto inventado', '["Uno", "Dos"]', 'A',
                 'Comentario ficticio.', $4)`,
        [versionId, hospitalId, caseId, isPublished],
      );
      await client.query("update clinical_case set current_version_id = $1 where id = $2", [
        versionId,
        caseId,
      ]);
    }
    await client.query("commit");
  } finally {
    client.release();
  }
  return { published, draft };
}

// Cubre: CA-CAS-08
describe("migración del estado de publicación de los casos", () => {
  it("publicado y borrador conservan su estado", async () => {
    const folder = mkdtempSync(join(tmpdir(), "aeris-migrations-"));
    try {
      previousMigrations(folder);
      await withTempSchema(async (schema) => {
        await runMigrations(databaseUrl, schema, folder);
        const pool = createPool(databaseUrl, schema);
        try {
          const ids = await seedPrevious(pool);

          await runMigrations(databaseUrl, schema);

          const { rows } = await pool.query<{ id: string; published: boolean }>(
            "select id, published from clinical_case",
          );
          expect(new Map(rows.map((row) => [row.id, row.published]))).toEqual(
            new Map([
              [ids.published, true],
              [ids.draft, false],
            ]),
          );
        } finally {
          await pool.end();
        }
      });
    } finally {
      rmSync(folder, { recursive: true, force: true });
    }
  });
});
