import { describe, expect, it } from "vitest";
import { createPool } from "./client.js";

// Cubre: CA-PLAT-11. Solo se ejecuta dentro del contenedor `tests`; sin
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
});
