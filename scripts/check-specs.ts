import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const REQUIRED_FILES = ["README.md", "design.md", "test-plan.md"];

/** Carpetas enlazadas en la tabla «Módulos» de `specs/README.md`. */
export function listModules(root: string): string[] {
  const index = readFileSync(join(root, "specs", "README.md"), "utf8");
  const section = index.split(/^## /m).find((part) => part.startsWith("Módulos")) ?? "";
  return [...section.matchAll(/\]\(([a-z-]+)\/README\.md\)/g)].map((match) => match[1] ?? "");
}

export function checkSpecs(root: string): string[] {
  const modules = listModules(root);
  if (modules.length === 0) return ["FALTA la tabla «Módulos» en specs/README.md"];

  const missing = modules.flatMap((module) =>
    REQUIRED_FILES.filter((file) => !existsSync(join(root, "specs", module, file))).map(
      (file) => `FALTA ${module}/${file}`,
    ),
  );
  const unlisted = readdirSync(join(root, "specs"), { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && entry.name !== "_template")
    .filter((entry) => !modules.includes(entry.name))
    .map((entry) => `FUERA DEL ÍNDICE ${entry.name}`);

  return [...missing, ...unlisted];
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const errors = checkSpecs(process.cwd());
  if (errors.length > 0) {
    for (const error of errors) console.error(error);
    process.exit(1);
  }
  console.log(`OK: ${listModules(process.cwd()).length} módulos`);
}
