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

/** Copia de las migraciones que se queda en `0004`. */
function previousMigrations(folder: string): void {
  cpSync(migrations, folder, { recursive: true });
  const path = join(folder, "meta/_journal.json");
  const journal = JSON.parse(readFileSync(path, "utf8")) as { entries: { idx: number }[] };
  journal.entries = journal.entries.filter((entry) => entry.idx <= 4);
  writeFileSync(path, JSON.stringify(journal));
}

/** Con su administrador: la base de datos no admite un hospital sin él. */
async function insertHospital(pool: pg.Pool, hospitalId: string): Promise<void> {
  const accountId = uuidv7();
  const client = await pool.connect();
  try {
    await client.query("begin");
    await client.query("insert into hospital (id, name, slug) values ($1, 'H', 'h')", [
      hospitalId,
    ]);
    await client.query("insert into account (id, email) values ($1, 'admin@fixture.example')", [
      accountId,
    ]);
    await client.query(
      `insert into membership (id, hospital_id, account_id, alias, is_admin, status)
       values ($1, $2, $3, 'admin', true, 'active')`,
      [uuidv7(), hospitalId, accountId],
    );
    await client.query("commit");
  } finally {
    client.release();
  }
}

// Cubre: CA-CUR-26
describe("migración de las cuentas de las invitaciones", () => {
  it("solo la invitación activa sin cuenta gana una cuenta sin verificar", async () => {
    const folder = mkdtempSync(join(tmpdir(), "aeris-migrations-"));
    try {
      previousMigrations(folder);
      await withTempSchema(async (schema) => {
        await runMigrations(databaseUrl, schema, folder);
        const pool = createPool(databaseUrl, schema);
        try {
          const hospitalId = uuidv7();
          await insertHospital(pool, hospitalId);
          await pool.query(
            "insert into account (id, email) values ($1, 'con-cuenta@fixture.example')",
            [uuidv7()],
          );
          const invitations: [string, string | null, string | null][] = [
            ["Activa@fixture.example", null, null],
            ["usada@fixture.example", null, "2026-01-01T00:00:00Z"],
            ["retirada@fixture.example", "2026-01-01T00:00:00Z", null],
            ["Con-Cuenta@fixture.example", null, null],
          ];
          for (const [email, revokedAt, usedAt] of invitations) {
            await pool.query(
              `insert into invitation (id, hospital_id, email, revoked_at, used_at)
               values ($1, $2, $3, $4, $5)`,
              [uuidv7(), hospitalId, email, revokedAt, usedAt],
            );
          }

          await runMigrations(databaseUrl, schema);

          const { rows } = await pool.query(
            `select email, email_verified_at is null as unverified, first_name
             from account where email <> 'admin@fixture.example' order by email`,
          );
          expect(rows).toEqual(
            ["activa@fixture.example", "con-cuenta@fixture.example"].map((email) => ({
              email,
              unverified: true,
              first_name: null,
            })),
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
