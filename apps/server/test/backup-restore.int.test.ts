import { createDb, createPool, runMigrations, uuidv7 } from "@aeris/db";
import { describe, expect, it } from "vitest";
import { dropTestSchema } from "../../../packages/db/src/testing/drop-schema.js";
import { seedTest } from "../../../packages/db/src/testing/seed-test.js";
import { withTempSchema } from "../../../packages/db/src/testing/temp-schema.js";
import { runBackup } from "../src/backup/backup.js";
import { runRestore } from "../src/backup/restore.js";
import { createBackupSandbox } from "./support/backup.js";

const databaseUrl = process.env.DATABASE_URL ?? "";

async function countRows(schema: string): Promise<Record<string, number>> {
  const pool = createPool(databaseUrl, schema);
  try {
    const tables = await pool.query<{ tablename: string }>(
      "select tablename from pg_tables where schemaname = $1 order by tablename",
      [schema],
    );
    const counts: Record<string, number> = {};
    for (const { tablename } of tables.rows) {
      const result = await pool.query<{ count: string }>(`select count(*) from "${tablename}"`);
      counts[tablename] = Number(result.rows[0]?.count);
    }
    return counts;
  } finally {
    await pool.end();
  }
}

async function seed(schema: string): Promise<void> {
  await runMigrations(databaseUrl, schema);
  const pool = createPool(databaseUrl, schema);
  try {
    await seedTest(createDb(pool));
    const inserted = await pool.query(
      `insert into question_confirmation
         (id, hospital_id, membership_id, question_id, version_id, confirmed_at, confirmed_year)
       select $1, q.hospital_id, m.id, q.id, q.current_version_id, now(), 2026
         from question q
         join membership m on m.hospital_id = q.hospital_id
         join account a on a.id = m.account_id
        where a.email = 'residente1@valme.example'
        limit 1`,
      [uuidv7()],
    );
    expect(inserted.rowCount).toBe(1);
  } finally {
    await pool.end();
  }
}

// Cubre: CA-PLAT-31
describe("restauración", () => {
  it("recupera datos, ficheros y disparadores, y solo en un destino vacío", async () => {
    const sandbox = createBackupSandbox();
    try {
      await withTempSchema(async (schema) => {
        await seed(schema);
        const keys = [
          await sandbox.upload(`${uuidv7()}/${uuidv7()}`, "primer fichero ficticio"),
          await sandbox.upload(`${uuidv7()}/${uuidv7()}`, "segundo fichero ficticio"),
        ];
        const sums = () => Promise.all(keys.map((key) => sandbox.sha256Of(key)));
        const before = { counts: await countRows(schema), sums: await sums() };
        expect(before.counts.membership).toBeGreaterThan(0);
        expect(before.counts.question_confirmation).toBe(1);

        const source = { ...sandbox.config(schema), filesPrefix: sandbox.prefix };
        const { snapshot } = await runBackup(source);

        await dropTestSchema(databaseUrl, schema);
        await sandbox.deleteObjects();

        const target = {
          dest: sandbox.dest,
          identityFile: sandbox.identityFile,
          databaseUrl,
          s3: sandbox.s3,
        };
        await expect(runRestore(target)).resolves.toEqual({
          snapshot,
          files: 2,
          tables: Object.keys(before.counts).length,
          missingFiles: 0,
        });
        expect(await countRows(schema)).toEqual(before.counts);
        expect(await sums()).toEqual(before.sums);

        const pool = createPool(databaseUrl, schema);
        try {
          await expect(
            pool.query(
              `update membership set status = 'suspended'
                where is_admin
                  and hospital_id = (select id from hospital where slug = 'prueba')`,
            ),
          ).rejects.toMatchObject({ constraint: "hospital_min_admin" });
        } finally {
          await pool.end();
        }

        await expect(runRestore(target, snapshot)).rejects.toThrow("El destino no está vacío");
        expect(await countRows(schema)).toEqual(before.counts);
      });
    } finally {
      await sandbox.cleanup();
    }
  });
});
