// Cubre: CA-NAV-06
import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const SRC = fileURLToPath(new URL("..", import.meta.url));
const HEX_COLOR = /#[0-9a-fA-F]{3,8}\b/;

describe("design tokens", () => {
  it("no hay colores hexadecimales fuera de tokens.css", () => {
    const offenders = readdirSync(SRC, { recursive: true, withFileTypes: true })
      .filter((entry) => entry.isFile())
      .map((entry) => relative(SRC, join(entry.parentPath, entry.name)))
      .filter((file) => file !== join("styles", "tokens.css"))
      // Los tests no son interfaz.
      .filter((file) => !/\.test\.tsx?$/.test(file))
      .filter((file) => HEX_COLOR.test(readFileSync(join(SRC, file), "utf8")));

    expect(offenders).toEqual([]);
  });
});
