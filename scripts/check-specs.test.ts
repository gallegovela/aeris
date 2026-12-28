import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { checkSpecs, listModules } from "./check-specs";

let root: string;

function addModule(name: string, files: string[]) {
  mkdirSync(join(root, "specs", name), { recursive: true });
  for (const file of files) writeFileSync(join(root, "specs", name, file), "");
}

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "aeris-specs-"));
  mkdirSync(join(root, "specs"));
  writeFileSync(
    join(root, "specs", "README.md"),
    "# Índice\n\n## Módulos\n\n| [uno](uno/README.md) |\n| [dos](dos/README.md) |\n\n## Otros\n",
  );
  addModule("uno", ["README.md", "design.md", "test-plan.md"]);
  addModule("_template", []);
});

afterEach(() => rmSync(root, { recursive: true, force: true }));

// Cubre: CA-PLAT-01
describe("checkSpecs", () => {
  it("indica el fichero que falta en un módulo", () => {
    addModule("dos", ["README.md", "design.md"]);

    expect(checkSpecs(root)).toEqual(["FALTA dos/test-plan.md"]);
  });

  it("no devuelve errores con todos los ficheros", () => {
    addModule("dos", ["README.md", "design.md", "test-plan.md"]);

    expect(checkSpecs(root)).toEqual([]);
    expect(listModules(root)).toEqual(["uno", "dos"]);
  });

  it("rechaza una carpeta que no está en el índice", () => {
    addModule("dos", ["README.md", "design.md", "test-plan.md"]);
    addModule("sobra", []);

    expect(checkSpecs(root)).toEqual(["FUERA DEL ÍNDICE sobra"]);
  });
});
