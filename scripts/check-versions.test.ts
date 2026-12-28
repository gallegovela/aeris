import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { checkVersions } from "./check-versions";

let root: string;

function write(path: string, content: unknown) {
  mkdirSync(dirname(join(root, path)), { recursive: true });
  writeFileSync(join(root, path), typeof content === "string" ? content : JSON.stringify(content));
}

function fixture(serverDependencies: Record<string, string>, lockPackages: object) {
  write(".nvmrc", "22.1.0\n");
  write("package.json", { workspaces: ["apps/*"], engines: { node: "22.x" } });
  write("apps/server/package.json", { dependencies: serverDependencies });
  write("package-lock.json", { packages: lockPackages });
}

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "aeris-versions-"));
});

afterEach(() => rmSync(root, { recursive: true, force: true }));

// Cubre: CA-PLAT-02
describe("checkVersions", () => {
  it("rechaza un rango con ^", () => {
    fixture({ hono: "^1.0.0" }, {});

    expect(checkVersions(root)).toEqual([expect.stringContaining("hono")]);
  });

  it("rechaza dos versiones de zod en el lockfile", () => {
    fixture(
      { zod: "1.0.0" },
      {
        "node_modules/zod": { version: "1.0.0" },
        "node_modules/otra/node_modules/zod": { version: "2.0.0" },
      },
    );

    expect(checkVersions(root)).toEqual([expect.stringContaining("zod: varias versiones")]);
  });

  it("acepta un árbol correcto con paquetes del propio repositorio", () => {
    fixture(
      { zod: "1.0.0", "@aeris/shared": "*" },
      { "node_modules/zod": { version: "1.0.0" } },
    );

    expect(checkVersions(root)).toEqual([]);
  });
});
