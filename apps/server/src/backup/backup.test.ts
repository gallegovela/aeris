import { chmodSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { runBackup } from "./backup.js";
import { loadBackupConfig, loadRestoreConfig } from "./config.js";
import { runRestore } from "./restore.js";
import { expiredSnapshots, parseSnapshotName, snapshotName } from "./retention.js";
import { assertPgMajor, pgEnv, rcloneEnv } from "./tools.js";

const s3 = {
  S3_ENDPOINT: "http://garage:3900",
  S3_REGION: "garage",
  S3_BUCKET: "cubo",
  S3_ACCESS_KEY_ID: "clave-ficticia",
  S3_SECRET_ACCESS_KEY: "secreto-ficticio",
};
const backupEnv = {
  BACKUP_DEST: "backup:copias/aeris",
  BACKUP_AGE_RECIPIENT: "age1ficticio",
  DATABASE_URL: "postgres://usuario:ficticia@bd:5432/aeris",
  ...s3,
};
const restoreEnv = {
  BACKUP_DEST: "backup:copias/aeris",
  BACKUP_AGE_IDENTITY_FILE: "/tmp/key.txt",
  RESTORE_DATABASE_URL: "postgres://usuario:ficticia@bd:5432/vacia",
  RESTORE_S3_BUCKET: "cubo-vacio",
  ...s3,
};

// Cubre: CA-PLAT-29
describe("configuración de copias", () => {
  it("lee las variables de copia con el esquema por defecto", () => {
    expect(loadBackupConfig(backupEnv)).toEqual({
      dest: "backup:copias/aeris",
      ageRecipient: "age1ficticio",
      databaseUrl: backupEnv.DATABASE_URL,
      dbSchema: "public",
      s3: {
        endpoint: s3.S3_ENDPOINT,
        region: s3.S3_REGION,
        bucket: s3.S3_BUCKET,
        accessKeyId: s3.S3_ACCESS_KEY_ID,
        secretAccessKey: s3.S3_SECRET_ACCESS_KEY,
      },
    });
  });

  it("lee las de restauración con el bucket de destino", () => {
    const config = loadRestoreConfig(restoreEnv);

    expect(config.databaseUrl).toBe(restoreEnv.RESTORE_DATABASE_URL);
    expect(config.s3.bucket).toBe("cubo-vacio");
  });

  it.each(Object.keys(backupEnv))("copia sin %s", (key) => {
    expect(() => loadBackupConfig({ ...backupEnv, [key]: "" })).toThrow(`Falta ${key}`);
    expect(() => loadBackupConfig({ ...backupEnv, [key]: undefined })).toThrow(`Falta ${key}`);
  });

  it.each(Object.keys(restoreEnv).filter((key) => key !== "S3_BUCKET"))(
    "restauración sin %s",
    (key) => {
      expect(() => loadRestoreConfig({ ...restoreEnv, [key]: "" })).toThrow(`Falta ${key}`);
    },
  );

  it("informa solo de la primera variable que falta", () => {
    expect(() => loadBackupConfig({})).toThrow(/^Falta BACKUP_DEST$/);
    expect(() => loadBackupConfig({ BACKUP_DEST: "/tmp/copias" })).toThrow(
      /^Falta BACKUP_AGE_RECIPIENT$/,
    );
    expect(() => loadRestoreConfig({ BACKUP_DEST: "/tmp/copias" })).toThrow(
      /^Falta BACKUP_AGE_IDENTITY_FILE$/,
    );
  });

  it.each(["/tmp/copias", "backup", "backup:", "otro:copias", "copias"])(
    "en producción rechaza el destino %s",
    (dest) => {
      const env = { NODE_ENV: "production", BACKUP_DEST: dest };

      expect(() => loadBackupConfig({ ...backupEnv, ...env })).toThrow(
        "Valor no válido en BACKUP_DEST",
      );
      expect(() => loadRestoreConfig({ ...restoreEnv, ...env })).toThrow(
        "Valor no válido en BACKUP_DEST",
      );
    },
  );

  it("fuera de producción admite además un directorio absoluto", () => {
    expect(loadBackupConfig({ ...backupEnv, BACKUP_DEST: "/tmp/copias" }).dest).toBe("/tmp/copias");
    expect(() => loadBackupConfig({ ...backupEnv, BACKUP_DEST: "copias" })).toThrow(
      "Valor no válido en BACKUP_DEST",
    );
  });

  it("rechaza una clave privada como destinatario", () => {
    expect(() =>
      loadBackupConfig({ ...backupEnv, BACKUP_AGE_RECIPIENT: "AGE-SECRET-KEY-1FICTICIA" }),
    ).toThrow("Valor no válido en BACKUP_AGE_RECIPIENT");
  });
});

// Cubre: CA-PLAT-30
describe("retención", () => {
  const now = new Date("2026-12-31T03:00:00.500Z");
  const daysAgo = (days: number) => snapshotName(new Date(now.getTime() - days * 86_400_000));

  it("nombra en UTC y lee de vuelta el nombre", () => {
    expect(snapshotName(now)).toBe("20261231T030000Z");
    expect(parseSnapshotName("20261231T030000Z")).toEqual(new Date("2026-12-31T03:00:00Z"));
    expect(parseSnapshotName("20260230T030000Z")).toBeNull();
    expect(parseSnapshotName("otra-cosa")).toBeNull();
  });

  it("caducan las de más de 30 días, sin la recién hecha ni los nombres ajenos", () => {
    const names = [daysAgo(31), daysAgo(30), daysAgo(29), daysAgo(0), "ajena", ""];

    expect(expiredSnapshots(names, now, daysAgo(0))).toEqual([daysAgo(31)]);
    expect(expiredSnapshots([daysAgo(31)], now, daysAgo(31))).toEqual([]);
  });
});

describe("entorno de las herramientas", () => {
  it("separa la URL de la base de datos en variables de libpq", () => {
    expect(pgEnv("postgres://usu:cl%40ve@bd/aeris?sslmode=disable")).toEqual({
      PGHOST: "bd",
      PGPORT: "5432",
      PGUSER: "usu",
      PGPASSWORD: "cl@ve",
      PGDATABASE: "aeris",
    });
  });

  // Cubre: CA-PLAT-29
  it("no deja que rclone intente crear los buckets", () => {
    const config = loadBackupConfig(backupEnv);

    expect(rcloneEnv(config.s3)).toMatchObject({
      RCLONE_CONFIG_SRC_TYPE: "s3",
      RCLONE_CONFIG_SRC_PROVIDER: "Other",
      RCLONE_CONFIG_SRC_FORCE_PATH_STYLE: "true",
      RCLONE_CONFIG_SRC_NO_CHECK_BUCKET: "true",
      RCLONE_CONFIG_BACKUP_NO_CHECK_BUCKET: "true",
    });
  });
});

// Cubre: CA-PLAT-16
describe("versión de las herramientas", () => {
  let bin: string;
  let dest: string;

  function fakeTool(tool: string, version: string) {
    const path = join(bin, tool);
    writeFileSync(path, `#!/bin/sh\necho "${tool} (PostgreSQL) ${version}"\n`);
    chmodSync(path, 0o755);
  }

  beforeEach(() => {
    bin = mkdtempSync(join(tmpdir(), "aeris-bin-"));
    dest = mkdtempSync(join(tmpdir(), "aeris-dest-"));
    vi.stubEnv("PATH", `${bin}:${process.env.PATH ?? ""}`);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    for (const dir of [bin, dest]) rmSync(dir, { recursive: true, force: true });
  });

  it("acepta la 18", async () => {
    fakeTool("pg_dump", "18.7 (Debian 18.7-1.pgdg12+1)");

    await expect(assertPgMajor("pg_dump")).resolves.toBe(18);
  });

  it("con pg_dump 17 la copia falla sin escribir en el destino", async () => {
    fakeTool("pg_dump", "17.0");
    const config = loadBackupConfig({ ...backupEnv, BACKUP_DEST: dest });

    await expect(runBackup(config)).rejects.toThrow("pg_dump 17: se exige 18 o superior");
    expect(readdirSync(dest)).toEqual([]);
  });

  it("con pg_restore 17 la restauración falla antes de descargar", async () => {
    fakeTool("pg_restore", "17.0");
    // Un destino que no existe: si llegara a descargar, el error sería de rclone.
    const config = loadRestoreConfig({ ...restoreEnv, BACKUP_DEST: join(dest, "no-existe") });

    await expect(runRestore(config)).rejects.toThrow("pg_restore 17: se exige 18 o superior");
  });
});
