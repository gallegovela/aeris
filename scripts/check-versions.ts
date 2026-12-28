import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

export const SINGLETONS = [
  "zod",
  "react",
  "react-dom",
  "typescript",
  "drizzle-orm",
  "hono",
  "@aws-sdk/client-s3",
];

const EXACT = /^\d+\.\d+\.\d+(-[\w.]+)?$/;
const DEPENDENCY_FIELDS = ["dependencies", "devDependencies", "optionalDependencies"] as const;

type Versions = { [name: string]: string | Versions };

interface Manifest {
  dependencies?: Versions;
  devDependencies?: Versions;
  optionalDependencies?: Versions;
  overrides?: Versions;
  engines?: { node?: string };
  workspaces?: string[];
}

interface Lockfile {
  packages?: Record<string, { version?: string }>;
}

function readJson<T>(path: string): T {
  return JSON.parse(readFileSync(path, "utf8")) as T;
}

/** `package.json` de la raíz y de cada workspace (patrones `carpeta/*`). */
function manifestPaths(root: string, manifest: Manifest): string[] {
  const workspaces = (manifest.workspaces ?? []).flatMap((pattern) => {
    const parent = pattern.replace(/\/\*$/, "");
    if (!existsSync(join(root, parent))) return [];
    return readdirSync(join(root, parent))
      .map((name) => join(parent, name, "package.json"))
      .filter((path) => existsSync(join(root, path)));
  });
  return ["package.json", ...workspaces];
}

/** Aplana también los `overrides` anidados. */
function entries(versions: Versions): [string, string][] {
  return Object.entries(versions).flatMap(([name, value]) =>
    typeof value === "string" ? [[name, value] as [string, string]] : entries(value),
  );
}

export function checkVersions(root: string): string[] {
  const errors: string[] = [];
  const rootManifest = readJson<Manifest>(join(root, "package.json"));
  const direct = new Map<string, Set<string>>();

  for (const path of manifestPaths(root, rootManifest)) {
    const manifest = readJson<Manifest>(join(root, path));
    for (const field of [...DEPENDENCY_FIELDS, "overrides"] as const) {
      for (const [name, version] of entries(manifest[field] ?? {})) {
        if (name.startsWith("@aeris/") && (version === "*" || version === "workspace:*")) continue;
        if (!EXACT.test(version)) {
          errors.push(`${path}: ${name} no tiene una versión exacta (${version})`);
        }
        if (field !== "overrides") {
          direct.set(name, (direct.get(name) ?? new Set()).add(version));
        }
      }
    }
  }

  for (const [name, versions] of direct) {
    if (versions.size > 1) {
      errors.push(`${name}: versiones distintas entre workspaces (${[...versions].join(", ")})`);
    }
  }

  const lock = readJson<Lockfile>(join(root, "package-lock.json"));
  for (const name of SINGLETONS) {
    const versions = new Set(
      Object.entries(lock.packages ?? {})
        .filter(([path]) => path === `node_modules/${name}` || path.endsWith(`/node_modules/${name}`))
        .map(([, entry]) => entry.version),
    );
    if (versions.size > 1) {
      errors.push(`${name}: varias versiones en package-lock.json (${[...versions].join(", ")})`);
    }
  }

  const nodeMajor = readFileSync(join(root, ".nvmrc"), "utf8").trim().replace(/^v/, "").split(".")[0];
  const enginesMajor = rootManifest.engines?.node?.match(/\d+/)?.[0];
  if (enginesMajor !== nodeMajor) {
    errors.push(`engines.node no coincide con la major de .nvmrc (${nodeMajor})`);
  }

  return errors;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const errors = checkVersions(process.cwd());
  if (errors.length > 0) {
    for (const error of errors) console.error(error);
    process.exit(1);
  }
  console.log("OK");
}
