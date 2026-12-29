import { createDb, createPool, insertHospitalWithAdmins, runMigrations, uuidv7 } from "@aeris/db";
import { describe, expect, it } from "vitest";
import { withTempSchema } from "../../../packages/db/src/testing/temp-schema.js";

const databaseUrl = process.env.DATABASE_URL ?? "";
const rejected = { code: "23514", constraint: "hospital_min_admin" };

type Pool = ReturnType<typeof createPool>;

async function withMigrated(fn: (pool: Pool) => Promise<void>) {
  await withTempSchema(async (schema) => {
    await runMigrations(databaseUrl, schema);
    const pool = createPool(databaseUrl, schema);
    try {
      await fn(pool);
    } finally {
      await pool.end();
    }
  });
}

function createHospital(pool: Pool, slug: string, admins = 1) {
  return createDb(pool).transaction((tx) =>
    insertHospitalWithAdmins(tx, {
      name: `Hospital ${slug}`,
      slug,
      adminEmails: Array.from({ length: admins }, (_, i) => `admin${i + 1}@${slug}.example`),
    }),
  );
}

const activeAdmins = async (pool: Pool, hospitalId: string) => {
  const result = await pool.query<{ total: number }>(
    "select count(*)::int as total from membership where hospital_id = $1 and is_admin and status = 'active'",
    [hospitalId],
  );
  return result.rows[0]?.total;
};

// Cubre: CA-PLAT-19 (CA-HOS-09)
describe("disparador de administradores mínimos", () => {
  it("impide quitar al único administrador", async () => {
    await withMigrated(async (pool) => {
      const { hospitalId, membershipIds } = await createHospital(pool, "uno");
      const id = membershipIds[0];

      await expect(
        pool.query("update membership set status = 'suspended' where id = $1", [id]),
      ).rejects.toMatchObject(rejected);
      await expect(
        pool.query("update membership set is_admin = false where id = $1", [id]),
      ).rejects.toMatchObject(rejected);
      await expect(pool.query("delete from membership where id = $1", [id])).rejects.toMatchObject(
        rejected,
      );
      expect(await activeAdmins(pool, hospitalId)).toBe(1);
    });
  });

  it("impide crear o reactivar un hospital sin administrador", async () => {
    await withMigrated(async (pool) => {
      const insert = (id: string, slug: string, status: string) =>
        pool.query("insert into hospital (id, name, slug, status) values ($1, 'H', $2, $3)", [
          id,
          slug,
          status,
        ]);

      await expect(insert(uuidv7(), "vacio", "active")).rejects.toMatchObject(rejected);

      const archived = uuidv7();
      await insert(archived, "archivado", "archived");
      await expect(
        pool.query("update hospital set status = 'active' where id = $1", [archived]),
      ).rejects.toMatchObject(rejected);
    });
  });

  it("con dos suspensiones simultáneas confirma exactamente una", async () => {
    await withMigrated(async (pool) => {
      for (let round = 0; round < 20; round += 1) {
        const { hospitalId, membershipIds } = await createHospital(pool, `h${round}`, 2);
        const clients = await Promise.all([pool.connect(), pool.connect()]);
        try {
          await Promise.all(
            clients.map(async (client, i) => {
              await client.query("begin");
              await client.query("update membership set status = 'suspended' where id = $1", [
                membershipIds[i],
              ]);
            }),
          );
          const results = await Promise.allSettled(clients.map((client) => client.query("commit")));

          expect(results.filter((result) => result.status === "fulfilled")).toHaveLength(1);
          expect(results.find((result) => result.status === "rejected")).toMatchObject({
            reason: rejected,
          });
        } finally {
          for (const client of clients) client.release();
        }
        expect(await activeAdmins(pool, hospitalId)).toBe(1);
      }
    });
  });

  it("permite archivar y borrar un hospital con sus membresías", async () => {
    await withMigrated(async (pool) => {
      const archived = await createHospital(pool, "archivable");
      await pool.query("update hospital set status = 'archived' where id = $1", [
        archived.hospitalId,
      ]);
      await pool.query("update membership set status = 'suspended' where hospital_id = $1", [
        archived.hospitalId,
      ]);

      const removed = await createHospital(pool, "borrable");
      const client = await pool.connect();
      try {
        await client.query("begin");
        await client.query("delete from membership where hospital_id = $1", [removed.hospitalId]);
        // Sin borrado en cascada: el alta crea también su itinerario y sus cursos.
        await client.query("delete from course where hospital_id = $1", [removed.hospitalId]);
        await client.query("delete from itinerary where hospital_id = $1", [removed.hospitalId]);
        await client.query("delete from hospital where id = $1", [removed.hospitalId]);
        await client.query("commit");
      } finally {
        client.release();
      }

      const left = await pool.query("select id from hospital where id = $1", [removed.hospitalId]);
      expect(left.rowCount).toBe(0);
    });
  });
});
