import { spawnSync } from "node:child_process";
import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const root = fileURLToPath(new URL("../../..", import.meta.url));
const folder = fileURLToPath(new URL("../migrations", import.meta.url));

// Cubre: CA-PLAT-17
describe("migraciones", () => {
  it("el esquema Drizzle no tiene cambios sin migración (db:check)", () => {
    const result = spawnSync(
      process.execPath,
      ["--import", "tsx", "scripts/db-generate.ts", "--check"],
      { cwd: root, encoding: "utf8" },
    );

    expect(result.stdout).toContain("Sin cambios");
    expect(result.status).toBe(0);
  });

  it('no califican con "public". ni usan extensiones', () => {
    const files = readdirSync(folder).filter((name) => name.endsWith(".sql"));

    expect(files).toEqual(expect.arrayContaining(["0000_init.sql", "0001_min_admin.sql"]));
    for (const name of files) {
      const content = readFileSync(`${folder}/${name}`, "utf8");
      expect(content, name).not.toMatch(/"public"\.|citext|CREATE EXTENSION/i);
    }
  });

  it("el journal tiene idx consecutivos y when estrictamente creciente", () => {
    const { entries } = JSON.parse(readFileSync(`${folder}/meta/_journal.json`, "utf8")) as {
      entries: { idx: number; when: number }[];
    };

    expect(entries.map((entry) => entry.idx)).toEqual(entries.map((_, index) => index));
    for (let i = 1; i < entries.length; i += 1) {
      expect(entries[i]?.when).toBeGreaterThan(entries[i - 1]?.when ?? Infinity);
    }
  });
});
