import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createPool } from "@aeris/db";
import type { RestoreConfig } from "./config.js";
import { Manifest, sha256File } from "./manifest.js";
import { parseSnapshotName } from "./retention.js";
import { assertPgMajor, BackupError, pgEnv, rcloneEnv, run } from "./tools.js";

const MANIFEST = "manifest.json.age";

/** La copia pedida o la más reciente; solo cuentan las que tienen manifiesto. */
async function findSnapshot(
  dest: string,
  env: NodeJS.ProcessEnv,
  requested?: string,
): Promise<string> {
  const listing = await run("rclone", ["lsf", "-R", "--files-only", dest], env);
  const complete = listing
    .split("\n")
    .filter((line) => line.endsWith(`/${MANIFEST}`))
    .map((line) => line.slice(0, -MANIFEST.length - 1))
    .filter((name) => parseSnapshotName(name) !== null)
    .sort();
  const found = requested ? complete.find((name) => name === requested) : complete.at(-1);
  if (!found) throw new BackupError("No hay ninguna copia completa");
  return found;
}

async function listKeys(bucket: string, env: NodeJS.ProcessEnv): Promise<string[]> {
  const listing = await run("rclone", ["lsf", "-R", "--files-only", `src:${bucket}`], env);
  return listing.split("\n").filter(Boolean);
}

const prefixOf = (key: string) => key.split("/")[0] ?? key;

/** Las entradas del índice salvo el propio esquema, que se crea antes. */
function withoutSchemaEntries(toc: string, schema: string): string {
  const entry = new RegExp(`^\\d+; \\d+ \\d+ (SCHEMA -|COMMENT - SCHEMA) ${schema} `);
  return toc
    .split("\n")
    .filter((line) => !entry.test(line))
    .join("\n");
}

export async function runRestore(
  config: RestoreConfig,
  snapshot?: string,
): Promise<{ snapshot: string; files: number; tables: number; missingFiles: number }> {
  await assertPgMajor("pg_restore");
  const dest = config.dest.replace(/\/+$/, "");
  const env = rcloneEnv(config.s3);
  const dir = await mkdtemp(join(tmpdir(), "aeris-restore-"));
  try {
    const name = await findSnapshot(dest, env, snapshot);
    const fetch = async (file: string) => {
      await run("rclone", ["copy", `${dest}/${name}/${file}.age`, dir], env);
      const path = join(dir, file);
      await run("age", ["-d", "-i", config.identityFile, "-o", path, `${path}.age`]);
      return path;
    };

    const manifest = Manifest.parse(
      JSON.parse(await readFile(await fetch("manifest.json"), "utf8")),
    );
    const dump = await fetch("db.dump");
    const tar = await fetch("files.tar");
    if (
      (await sha256File(dump)) !== manifest.db.sha256 ||
      (await sha256File(tar)) !== manifest.files.sha256
    ) {
      throw new BackupError("ChecksumMismatch");
    }
    const { schema, counts } = manifest;
    const { objects } = manifest.files;

    // `createPool` valida el nombre del esquema antes de que llegue a una consulta.
    const pool = createPool(config.databaseUrl, schema);
    try {
      // Destino vacío, o no se escribe nada.
      const tables = await pool.query("select 1 from pg_tables where schemaname = $1 limit 1", [
        schema,
      ]);
      const prefixes = new Set(objects.map(prefixOf));
      const taken = (await listKeys(config.s3.bucket, env)).some((key) =>
        prefixes.has(prefixOf(key)),
      );
      if (tables.rows.length > 0 || taken) throw new BackupError("El destino no está vacío");

      // Mismo nombre de esquema: las funciones de los disparadores fijan su `search_path`.
      await pool.query(`CREATE SCHEMA IF NOT EXISTS "${schema}"`);
      const list = join(dir, "restore.list");
      await writeFile(list, withoutSchemaEntries(await run("pg_restore", ["-l", dump]), schema));
      const connection = pgEnv(config.databaseUrl);
      await run(
        "pg_restore",
        [
          "-d",
          connection.PGDATABASE ?? "",
          "--exit-on-error",
          "--single-transaction",
          "--no-owner",
          "--no-privileges",
          `--use-list=${list}`,
          dump,
        ],
        connection,
      );

      const filesDir = join(dir, "files");
      await mkdir(filesDir);
      await run("tar", ["-xf", tar, "-C", filesDir]);
      await run("rclone", ["copy", filesDir, `src:${config.s3.bucket}`], env);

      for (const [table, expected] of Object.entries(counts)) {
        const result = await pool.query<{ count: string }>(
          `select count(*) from "${schema}"."${table}"`,
        );
        if (Number(result.rows[0]?.count) !== expected) throw new BackupError("CountMismatch");
      }
      const restored = new Set(await listKeys(config.s3.bucket, env));
      if (!objects.every((key) => restored.has(key))) throw new BackupError("MissingObject");

      // Solo se informa: filas de `file` cuyo objeto no está en la copia.
      const stored = await pool.query<{ storage_key: string }>(
        `select storage_key from "${schema}".file`,
      );
      const copied = new Set(objects);
      const missingFiles = stored.rows.filter((row) => !copied.has(row.storage_key)).length;

      return {
        snapshot: name,
        files: objects.length,
        tables: Object.keys(counts).length,
        missingFiles,
      };
    } finally {
      await pool.end();
    }
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}
