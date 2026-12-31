import { execFile } from "node:child_process";
import type { SourceConfig } from "./config.js";

/** El mensaje nunca lleva URL, claves ni la salida de las herramientas. */
export class BackupError extends Error {}

const MIN_PG_MAJOR = 18;

/** Sin shell. El stderr de la herramienta se captura y no se reenvía. */
export function run(cmd: string, args: string[], env?: NodeJS.ProcessEnv): Promise<string> {
  return new Promise((resolve, reject) => {
    execFile(
      cmd,
      args,
      { env: { ...process.env, ...env }, maxBuffer: 64 * 1024 * 1024 },
      (error, stdout) => {
        if (error) reject(new BackupError(`Falla ${cmd} (código ${error.code ?? error.signal})`));
        else resolve(stdout);
      },
    );
  });
}

export async function assertPgMajor(
  tool: "pg_dump" | "pg_restore",
  env?: NodeJS.ProcessEnv,
): Promise<number> {
  const output = await run(tool, ["--version"], env);
  const major = Number(/\(PostgreSQL\) (\d+)/.exec(output)?.[1] ?? 0);
  if (major < MIN_PG_MAJOR) {
    throw new BackupError(`${tool} ${major}: se exige ${MIN_PG_MAJOR} o superior`);
  }
  return major;
}

export function pgEnv(databaseUrl: string): NodeJS.ProcessEnv {
  const url = new URL(databaseUrl);
  return {
    PGHOST: url.hostname,
    PGPORT: url.port || "5432",
    PGUSER: decodeURIComponent(url.username),
    PGPASSWORD: decodeURIComponent(url.password),
    PGDATABASE: decodeURIComponent(url.pathname.slice(1)),
  };
}

/**
 * Remoto `src` (el bucket). Sin `no_check_bucket`, rclone puede intentar crear el
 * bucket y unas claves limitadas fallan; por eso también se fija en `backup`.
 */
export function rcloneEnv(s3: SourceConfig["s3"]): NodeJS.ProcessEnv {
  return {
    RCLONE_CONFIG_SRC_TYPE: "s3",
    RCLONE_CONFIG_SRC_PROVIDER: "Other",
    RCLONE_CONFIG_SRC_ENDPOINT: s3.endpoint,
    RCLONE_CONFIG_SRC_REGION: s3.region,
    RCLONE_CONFIG_SRC_ACCESS_KEY_ID: s3.accessKeyId,
    RCLONE_CONFIG_SRC_SECRET_ACCESS_KEY: s3.secretAccessKey,
    RCLONE_CONFIG_SRC_FORCE_PATH_STYLE: "true",
    RCLONE_CONFIG_SRC_NO_CHECK_BUCKET: "true",
    RCLONE_CONFIG_BACKUP_NO_CHECK_BUCKET: "true",
  };
}
