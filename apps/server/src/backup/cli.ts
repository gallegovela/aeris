// `node apps/server/dist/backup/cli.js backup | restore [<copia>]`. Los errores van
// por stderr para que el `cron` solo envíe correo si algo falla.
import { describeError } from "@aeris/db";
import { runBackup } from "./backup.js";
import { loadBackupConfig, loadRestoreConfig } from "./config.js";
import { runRestore } from "./restore.js";
import { BackupError } from "./tools.js";

async function execute([command, snapshot]: string[]): Promise<string> {
  if (command === "backup") {
    const result = await runBackup(loadBackupConfig(process.env));
    return `copia ${result.snapshot}, ${result.files} ficheros, ${result.pruned.length} caducadas borradas`;
  }
  if (command === "restore") {
    const result = await runRestore(loadRestoreConfig(process.env), snapshot);
    return `restaurada ${result.snapshot}: ${result.tables} tablas, ${result.files} ficheros, ${result.missingFiles} sin fichero`;
  }
  throw new BackupError("Uso: cli.js backup | restore [<copia>]");
}

try {
  process.stdout.write(`OK: ${await execute(process.argv.slice(2))}\n`);
} catch (error) {
  // De un error ajeno solo se imprime el código: el mensaje puede llevar datos.
  const message =
    error instanceof BackupError
      ? error.message
      : `Falla inesperada (código ${describeError(error).code})`;
  process.stderr.write(`ERROR: ${message}\n`);
  process.exitCode = 1;
}
