import { describe, expect, it } from "vitest";
import { createPool } from "./client.js";

// Cubre: CA-PLAT-11 y CA-PLAT-15. Solo se ejecuta dentro del contenedor `tests`; sin
// DATABASE_URL falla a propósito, nunca se omite.
describe("createPool", () => {
  it("hace una consulta real a PostgreSQL", async () => {
    expect(process.env.DATABASE_URL).toBeDefined();
    const pool = createPool(process.env.DATABASE_URL ?? "");
    try {
      const result = await pool.query<{ ok: number }>("select 1 as ok");
      expect(result.rows[0]?.ok).toBe(1);
    } finally {
      await pool.end();
    }
  });

  it("se conecta a PostgreSQL 18", async () => {
    expect(process.env.DATABASE_URL).toBeDefined();
    const pool = createPool(process.env.DATABASE_URL ?? "");
    try {
      const result = await pool.query<{ num: number }>(
        "select current_setting('server_version_num')::int as num",
      );
      const num = result.rows[0]?.num ?? 0;
      expect(Math.floor(num / 10000)).toBe(18);
    } finally {
      await pool.end();
    }
  });
});
