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

/** Copia de las migraciones que se queda en `0001`. */
function previousMigrations(folder: string): void {
  cpSync(migrations, folder, { recursive: true });
  const path = join(folder, "meta/_journal.json");
  const journal = JSON.parse(readFileSync(path, "utf8")) as { entries: { idx: number }[] };
  journal.entries = journal.entries.filter((entry) => entry.idx <= 1);
  writeFileSync(path, JSON.stringify(journal));
}

/** Datos con el esquema anterior, insertados por SQL. */
async function seedPrevious(pool: pg.Pool) {
  const hospitalId = uuidv7();
  const ids = {
    admin1: uuidv7(),
    admin2: uuidv7(),
    resident: uuidv7(),
    suspended: uuidv7(),
    tutor: uuidv7(),
    pending: uuidv7(),
    rejected: uuidv7(),
  };
  const members: [keyof typeof ids, string, string, number | null, string | null][] = [
    ["admin1", "admin", "active", null, null],
    ["admin2", "admin", "active", null, null],
    ["resident", "resident", "active", 3, "2024-05-20"],
    ["suspended", "resident", "suspended", 2, null],
    ["tutor", "tutor", "active", null, null],
    ["pending", "resident", "pending", 1, null],
    ["rejected", "tutor", "rejected", null, null],
  ];

  const client = await pool.connect();
  try {
    await client.query("begin");
    await client.query("insert into hospital (id, name, slug) values ($1, 'H', 'h')", [
      hospitalId,
    ]);
    for (const [name, role, status, course, joinDate] of members) {
      const accountId = uuidv7();
      await client.query("insert into account (id, email) values ($1, $2)", [
        accountId,
        `${name}@fixture.example`,
      ]);
      await client.query(
        `insert into membership (id, hospital_id, account_id, alias, role, status, course, join_date)
         values ($1, $2, $3, $4, $5, $6, $7, $8)`,
        [ids[name], hospitalId, accountId, name, role, status, course, joinDate],
      );
      if (status === "pending" || status === "rejected") {
        await client.query(
          `insert into session (id_hash, account_id, active_hospital_id, active_membership_id,
                                expires_at, last_seen_at)
           values ($1, $2, $3, $4, now() + interval '1 hour', now())`,
          [name, accountId, hospitalId, ids[name]],
        );
      }
    }
    await client.query(
      `insert into invitation (id, hospital_id, email, role)
       values ($1, $2, 'pending@fixture.example', 'resident')`,
      [uuidv7(), hospitalId],
    );
    const moduleId = uuidv7();
    await client.query(
      "insert into module (id, hospital_id, name, cover) values ($1, $2, 'M', 1)",
      [moduleId, hospitalId],
    );
    for (const course of [2, 4]) {
      await client.query(
        "insert into module_course (hospital_id, module_id, course) values ($1, $2, $3)",
        [hospitalId, moduleId, course],
      );
    }
    await client.query(
      "insert into rubric (hospital_id, year, study_points, weights) values ($1, 2026, 10, '{}')",
      [hospitalId],
    );
    await client.query("commit");
  } finally {
    client.release();
  }
  return { hospitalId, ids };
}

const rows = async (pool: pg.Pool, query: string) =>
  (await pool.query<Record<string, unknown>>(query)).rows;

// Cubre: CA-CUR-11, CA-CUR-01
describe("migración a itinerarios e inscripciones", () => {
  it("una base anterior conserva los administradores y no concede acceso de más", async () => {
    const folder = mkdtempSync(join(tmpdir(), "aeris-migrations-"));
    try {
      previousMigrations(folder);
      await withTempSchema(async (schema) => {
        await runMigrations(databaseUrl, schema, folder);
        const pool = createPool(databaseUrl, schema);
        try {
          const { hospitalId, ids } = await seedPrevious(pool);

          await runMigrations(databaseUrl, schema);

          expect(
            await rows(
              pool,
              `select i.name as itinerary, c.position, c.name from course c
               join itinerary i on i.id = c.itinerary_id
               where c.hospital_id = '${hospitalId}' order by c.position`,
            ),
          ).toEqual(
            [1, 2, 3, 4, 5].map((n) => ({
              itinerary: "Cirugía General y Digestiva",
              position: n,
              name: `R${n}`,
            })),
          );
          expect(
            await rows(
              pool,
              `select m.alias, m.is_admin, m.status, e.role, c.name as course,
                      e.join_date::text as join_date
               from membership m
               left join enrollment e on e.membership_id = m.id
               left join course c on c.id = e.course_id
               order by m.alias`,
            ),
          ).toEqual(
            (
              [
                ["admin1", true, "active", null, null, null],
                ["admin2", true, "active", null, null, null],
                ["resident", false, "active", "resident", "R3", "2024-05-20"],
                ["suspended", false, "suspended", "resident", "R2", null],
                ["tutor", false, "active", null, null, null],
              ] as const
            ).map(([alias, is_admin, status, role, course, join_date]) => ({
              alias,
              is_admin,
              status,
              role,
              course,
              join_date,
            })),
          );
          expect(await rows(pool, "select id_hash from session")).toEqual([]);
          expect(await rows(pool, "select revoked_at is not null as revoked from invitation")).toEqual(
            [{ revoked: true }],
          );
          expect(
            await rows(
              pool,
              `select c.name as course, mc.itinerary_id = m.itinerary_id as same_itinerary,
                      m.itinerary_id = i.id as module_ok, r.itinerary_id = i.id as rubric_ok
               from module_course mc
               join module m on m.id = mc.module_id
               join course c on c.id = mc.course_id
               join itinerary i on i.hospital_id = m.hospital_id
               join rubric r on r.hospital_id = m.hospital_id
               order by c.position`,
            ),
          ).toEqual(
            ["R2", "R4"].map((course) => ({
              course,
              same_itinerary: true,
              module_ok: true,
              rubric_ok: true,
            })),
          );
          // El mínimo de un administrador sigue en pie con `is_admin`.
          await expect(
            pool.query("update membership set status = 'suspended' where id in ($1, $2)", [
              ids.admin1,
              ids.admin2,
            ]),
          ).rejects.toMatchObject({ constraint: "hospital_min_admin" });
        } finally {
          await pool.end();
        }
      });
    } finally {
      rmSync(folder, { recursive: true, force: true });
    }
  });
});
