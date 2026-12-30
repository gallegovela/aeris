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

/** Copia de las migraciones que se queda en `0006`. */
function previousMigrations(folder: string): void {
  cpSync(migrations, folder, { recursive: true });
  const path = join(folder, "meta/_journal.json");
  const journal = JSON.parse(readFileSync(path, "utf8")) as { entries: { idx: number }[] };
  journal.entries = journal.entries.filter((entry) => entry.idx <= 6);
  writeFileSync(path, JSON.stringify(journal));
}

const insertSession = (
  pool: pg.Pool,
  id: string,
  accountId: string,
  hospitalId: string | null,
  membershipId: string | null,
) =>
  pool.query(
    `insert into session (id_hash, account_id, active_hospital_id, active_membership_id,
                          expires_at, last_seen_at)
     values ($1, $2, $3, $4, now() + interval '1 hour', now())`,
    [id, accountId, hospitalId, membershipId],
  );

/** Un hospital con dos administradores y sesiones con y sin hospital. */
async function seedPrevious(pool: pg.Pool) {
  const hospitalId = uuidv7();
  const accounts = [uuidv7(), uuidv7()] as const;
  const members = [uuidv7(), uuidv7()] as const;

  const client = await pool.connect();
  try {
    await client.query("begin");
    await client.query("insert into hospital (id, name, slug) values ($1, 'H', 'h')", [
      hospitalId,
    ]);
    for (const index of [0, 1] as const) {
      await client.query("insert into account (id, email) values ($1, $2)", [
        accounts[index],
        `admin${index}@fixture.example`,
      ]);
      await client.query(
        `insert into membership (id, hospital_id, account_id, alias, is_admin, status)
         values ($1, $2, $3, $4, true, 'active')`,
        [members[index], hospitalId, accounts[index], `admin${index}`],
      );
    }
    await client.query("commit");
  } finally {
    client.release();
  }
  await insertSession(pool, "con-hospital", accounts[0], hospitalId, members[0]);
  await insertSession(pool, "sin-hospital", accounts[1], null, null);
  return { hospitalId, accounts, members };
}

// Cubre: CA-AUT-40
describe("migración de `session`", () => {
  it("conserva las sesiones y solo admite de más el hospital sin membresía", async () => {
    const folder = mkdtempSync(join(tmpdir(), "aeris-migrations-"));
    try {
      previousMigrations(folder);
      await withTempSchema(async (schema) => {
        await runMigrations(databaseUrl, schema, folder);
        const pool = createPool(databaseUrl, schema);
        try {
          const { hospitalId, accounts, members } = await seedPrevious(pool);

          await runMigrations(databaseUrl, schema);

          const { rows } = await pool.query("select id_hash from session order by id_hash");
          expect(rows).toEqual([{ id_hash: "con-hospital" }, { id_hash: "sin-hospital" }]);

          // Membresía sin hospital, hospital inexistente y membresía de otra cuenta.
          await expect(
            insertSession(pool, "a", accounts[0], null, members[0]),
          ).rejects.toMatchObject({ constraint: "session_active_membership_ck" });
          await expect(
            insertSession(pool, "b", accounts[0], uuidv7(), null),
          ).rejects.toMatchObject({ constraint: "session_active_hospital_id_fk" });
          await expect(
            insertSession(pool, "c", accounts[0], hospitalId, members[1]),
          ).rejects.toMatchObject({ constraint: "session_active_membership_fk" });

          await insertSession(pool, "consulta", accounts[0], hospitalId, null);
        } finally {
          await pool.end();
        }
      });
    } finally {
      rmSync(folder, { recursive: true, force: true });
    }
  });
});
