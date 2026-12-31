import { mkdir, mkdtemp, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, relative, sep } from "node:path";
import { createPool } from "@aeris/db";
import type { BackupConfig } from "./config.js";
import { type Manifest, sha256File } from "./manifest.js";
import { expiredSnapshots, snapshotName } from "./retention.js";
import { assertPgMajor, pgEnv, rcloneEnv, run } from "./tools.js";

/**
 * Vuelca el esquema con la misma instantánea con la que se cuentan las filas,
 * para que el manifiesto y el volcado coincidan.
 */
async function dumpDatabase(config: BackupConfig, path: string): Promise<Manifest["counts"]> {
  const pool = createPool(config.databaseUrl, config.dbSchema);
  try {
    const client = await pool.connect();
    try {
      await client.query("BEGIN ISOLATION LEVEL REPEATABLE READ");
      const exported = await client.query<{ id: string }>("select pg_export_snapshot() as id");
      const tables = await client.query<{ tablename: string }>(
        "select tablename from pg_tables where schemaname = $1 order by tablename",
        [config.dbSchema],
      );
      const counts: Manifest["counts"] = {};
      for (const { tablename } of tables.rows) {
        const result = await client.query<{ count: string }>(
          `select count(*) from "${config.dbSchema}"."${tablename}"`,
        );
        counts[tablename] = Number(result.rows[0]?.count);
      }
      await run(
        "pg_dump",
        ["-Fc", `--snapshot=${exported.rows[0]?.id}`, `--schema=${config.dbSchema}`, "-f", path],
        pgEnv(config.databaseUrl),
      );
      await client.query("COMMIT");
      return counts;
    } finally {
      // Cierra la conexión: también deshace la transacción si algo ha fallado.
      client.release(true);
    }
  } finally {
    await pool.end();
  }
}

async function listFiles(dir: string): Promise<string[]> {
  const entries = await readdir(dir, { recursive: true, withFileTypes: true });
  return entries
    .filter((entry) => entry.isFile())
    .map((entry) => relative(dir, join(entry.parentPath, entry.name)).split(sep).join("/"))
    .sort();
}

export async function runBackup(
  config: BackupConfig,
  now: Date = new Date(),
): Promise<{ snapshot: string; files: number; pruned: string[] }> {
  const pgDumpMajor = await assertPgMajor("pg_dump");
  const snapshot = snapshotName(now);
  const dest = config.dest.replace(/\/+$/, "");
  const env = rcloneEnv(config.s3);
  const dir = await mkdtemp(join(tmpdir(), "aeris-backup-"));
  try {
    const dump = join(dir, "db.dump");
    const counts = await dumpDatabase(config, dump);

    // Después del volcado: lo que referencia la base de datos ya existe.
    const filesDir = join(dir, "files");
    await mkdir(filesDir);
    const prefix = config.filesPrefix;
    await run(
      "rclone",
      [
        "copy",
        prefix ? `src:${config.s3.bucket}/${prefix}` : `src:${config.s3.bucket}`,
        prefix ? join(filesDir, prefix) : filesDir,
      ],
      env,
    );
    const objects = await listFiles(filesDir);

    const tar = join(dir, "files.tar");
    await run("tar", ["-cf", tar, "-C", filesDir, "."]);

    const manifest: Manifest = {
      version: 1,
      createdAt: now.toISOString(),
      schema: config.dbSchema,
      pgDumpMajor,
      db: { sha256: await sha256File(dump) },
      files: { sha256: await sha256File(tar), objects },
      counts,
    };
    const manifestPath = join(dir, "manifest.json");
    await writeFile(manifestPath, JSON.stringify(manifest));

    // El manifiesto, el último: una copia sin él está incompleta.
    for (const path of [dump, tar, manifestPath]) {
      await run("age", ["-r", config.ageRecipient, "-o", `${path}.age`, path]);
      await run("rclone", ["copy", `${path}.age`, `${dest}/${snapshot}`], env);
    }

    // Solo tras una copia correcta.
    const listing = await run("rclone", ["lsf", "--dirs-only", dest], env);
    const names = listing.split("\n").map((line) => line.replace(/\/$/, ""));
    const pruned = expiredSnapshots(names, now, snapshot);
    for (const name of pruned) await run("rclone", ["purge", `${dest}/${name}`], env);

    return { snapshot, files: objects.length, pruned };
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}
