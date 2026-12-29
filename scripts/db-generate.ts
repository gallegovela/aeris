// `db:generate` crea migraciones; `db:check` (`--check`) falla si el esquema
// tiene cambios sin migración. El resto de argumentos pasa a `drizzle-kit`.
import { spawnSync } from "node:child_process";
import {
  cpSync,
  existsSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { basename, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const packageDir = join(root, "packages/db");
const drizzleKit = join(root, "node_modules/drizzle-kit/bin.cjs");

// Antes de la primera migración la carpeta no existe.
const sqlFiles = (dir: string) =>
  existsSync(dir) ? readdirSync(dir).filter((name) => name.endsWith(".sql")) : [];

/** Genera en `out` (relativo a `packages/db`) y devuelve los `.sql` nuevos. */
function generate(out: string, args: string[]): string[] {
  const dir = join(packageDir, out);
  const before = new Set(sqlFiles(dir));
  const result = spawnSync(process.execPath, ["--import", "tsx", drizzleKit, "generate", ...args], {
    cwd: packageDir,
    env: { ...process.env, DRIZZLE_OUT: out },
    stdio: ["ignore", "inherit", "inherit"],
  });
  if (result.status !== 0) throw new Error("drizzle-kit ha fallado");

  const added = sqlFiles(dir).filter((name) => !before.has(name));
  // `drizzle-kit` escribe `"public".` en las claves foráneas y eso rompe el
  // aislamiento por esquema.
  for (const name of added) {
    const file = join(dir, name);
    writeFileSync(file, readFileSync(file, "utf8").replaceAll('"public".', ""));
  }
  return added;
}

function main(argv: string[]): number {
  const args = argv.filter((arg) => arg !== "--check");
  if (!argv.includes("--check")) {
    generate("./migrations", args);
    return 0;
  }

  const copy = mkdtempSync(join(packageDir, ".drizzle-check-"));
  try {
    cpSync(join(packageDir, "migrations"), copy, { recursive: true });
    const added = generate(`./${basename(copy)}`, args);
    if (added.length > 0) {
      console.error("Hay cambios de esquema sin migración");
      return 1;
    }
    console.log("Sin cambios");
    return 0;
  } finally {
    rmSync(copy, { recursive: true, force: true });
  }
}

process.exit(main(process.argv.slice(2)));
