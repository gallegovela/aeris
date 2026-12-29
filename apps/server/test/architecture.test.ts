import { readdirSync, readFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import * as db from "@aeris/db";
import { ESLint } from "eslint";
import { describe, expect, it } from "vitest";
import * as privateSchema from "../../../packages/db/src/schema/private.js";

const root = fileURLToPath(new URL("../../../", import.meta.url));

const SCHEMA = /(^|\/)schema\/private(\.js|\.ts)?$/;
const REPOSITORIES = [
  /^@aeris\/db\/private(\/|$)/,
  /(^|\/)private\/[^/]*$/,
  /(^|\/)private(\.js)?$/,
];
const EXEMPT = [
  /^packages\/db\/src\/private\//,
  /^packages\/db\/src\/testing\//,
  /\.test\.ts$/,
  /^apps\/server\/test\//,
];
const REPOSITORY_USERS = /^apps\/server\/src\/(practice|clinical-cases|me)\//;
// `from "…"`, `import("…")` e `import "…"`.
const IMPORT = /(?:\bfrom\s*|\bimport\s*\(\s*|\bimport\s+)["'`]([^"'`]+)["'`]/g;

export function findPrivateImports(files: { path: string; source: string }[]): string[] {
  return files.flatMap(({ path, source }) => {
    if (EXEMPT.some((pattern) => pattern.test(path))) return [];
    const forbidden = REPOSITORY_USERS.test(path) ? [SCHEMA] : [SCHEMA, ...REPOSITORIES];
    return [...source.matchAll(IMPORT)]
      .map((match) => match[1] ?? "")
      .filter((specifier) => forbidden.some((pattern) => pattern.test(specifier)))
      .map((specifier) => `${path}: ${specifier}`);
  });
}

function sourceFiles(): { path: string; source: string }[] {
  return ["apps", "packages"].flatMap((group) =>
    readdirSync(join(root, group)).flatMap((workspace) => {
      const src = join(root, group, workspace, "src");
      return readdirSync(src, { recursive: true, withFileTypes: true })
        .filter((entry) => entry.isFile() && /\.tsx?$/.test(entry.name))
        .map((entry) => {
          const file = join(entry.parentPath ?? dirname(src), entry.name);
          return { path: relative(root, file), source: readFileSync(file, "utf8") };
        });
    }),
  );
}

// Cubre: CA-REG-05
describe("barrera de importaciones privadas", () => {
  it("el código no importa lo privado fuera de lo permitido", () => {
    const files = sourceFiles();

    expect(files.map((file) => file.path)).toContain("packages/db/src/private/index.ts");
    expect(findPrivateImports(files)).toEqual([]);
  });

  it("detecta imports estáticos y dinámicos infractores", () => {
    const path = "apps/server/src/tracking/x.ts";
    const sources = [
      'import { asOwner } from "@aeris/db/private";',
      'const repo = await import("@aeris/db/private");',
      'import "../../../../packages/db/src/private/index.js";',
      'export * from "../../../../packages/db/src/schema/private.js";',
    ];

    for (const source of sources) {
      expect(findPrivateImports([{ path, source }])).toHaveLength(1);
    }
  });

  it("permite los repositorios a practice, pero no el esquema", () => {
    const path = "apps/server/src/practice/x.ts";

    expect(
      findPrivateImports([{ path, source: 'import { asOwner } from "@aeris/db/private";' }]),
    ).toEqual([]);
    expect(
      findPrivateImports([{ path, source: 'import { attempt } from "../schema/private.js";' }]),
    ).toHaveLength(1);
  });

  it("@aeris/db no exporta ninguna tabla privada", () => {
    const tables: unknown[] = Object.values(privateSchema);
    const exported: unknown[] = Object.values(db);

    expect(tables.length).toBeGreaterThan(0);
    expect(exported.filter((value) => tables.includes(value))).toEqual([]);
    expect(Object.keys(db).filter((name) => name in privateSchema)).toEqual([]);
  });
});

// Cubre: CA-REG-05
describe("eslint", () => {
  const eslint = new ESLint({ cwd: root });

  async function restricted(filePath: string, specifier: string) {
    const code = `import * as target from "${specifier}";\nexport default target;\n`;
    const results = await eslint.lintText(code, { filePath: join(root, filePath) });
    return results
      .flatMap((result) => result.messages)
      .filter((message) => message.ruleId === "no-restricted-imports");
  }

  it("impide a tracking importar los repositorios privados", async () => {
    const messages = await restricted("apps/server/src/tracking/x.ts", "@aeris/db/private");

    expect(messages.length).toBeGreaterThanOrEqual(1);
    expect(messages[0]?.severity).toBe(2);
  });

  it("permite a practice importar los repositorios privados", async () => {
    expect(await restricted("apps/server/src/practice/x.ts", "@aeris/db/private")).toEqual([]);
  });

  it("impide a practice importar el esquema privado", async () => {
    const messages = await restricted(
      "apps/server/src/practice/x.ts",
      "../../../../packages/db/src/schema/private.js",
    );

    expect(messages.length).toBeGreaterThanOrEqual(1);
  });
});
