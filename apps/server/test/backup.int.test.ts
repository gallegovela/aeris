import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { runMigrations } from "@aeris/db";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { withTempSchema } from "../../../packages/db/src/testing/temp-schema.js";
import { runBackup } from "../src/backup/backup.js";
import { Manifest, sha256File } from "../src/backup/manifest.js";
import { snapshotName } from "../src/backup/retention.js";
import { runtimePath } from "./runtime.js";
import { createBackupSandbox } from "./support/backup.js";

const databaseUrl = process.env.DATABASE_URL ?? "";
const FILES = ["db.dump.age", "files.tar.age", "manifest.json.age"];

let sandbox: ReturnType<typeof createBackupSandbox>;

beforeEach(() => {
  sandbox = createBackupSandbox();
});

afterEach(async () => {
  await sandbox.cleanup();
});

async function withMigratedSchema(fn: (schema: string) => Promise<void>) {
  await withTempSchema(async (schema) => {
    await runMigrations(databaseUrl, schema);
    await fn(schema);
  });
}

const config = (schema: string) => ({ ...sandbox.config(schema), filesPrefix: sandbox.prefix });

function decrypt(path: string): string {
  const out = join(sandbox.dir, `claro-${path.split("/").at(-1)}`);
  execFileSync("age", ["-d", "-i", sandbox.identityFile, "-o", out, path]);
  return out;
}

/** Una copia anterior, con la antigüedad indicada. */
function oldSnapshot(now: Date, days: number): string {
  const name = snapshotName(new Date(now.getTime() - days * 86_400_000));
  mkdirSync(join(sandbox.dest, name), { recursive: true });
  writeFileSync(join(sandbox.dest, name, "manifest.json.age"), "copia anterior ficticia");
  return name;
}

// Cubre: CA-PLAT-29
describe("copia", () => {
  it("deja una carpeta con fecha, cifrada y con su manifiesto", async () => {
    await withMigratedSchema(async (schema) => {
      const key = await sandbox.upload("hospital/fichero", "contenido ficticio");

      const result = await runBackup(config(schema), new Date("2026-12-31T02:00:00Z"));

      expect(result).toEqual({ snapshot: "20261231T020000Z", files: 1, pruned: [] });
      const folder = join(sandbox.dest, result.snapshot);
      expect(readdirSync(folder).sort()).toEqual(FILES);
      for (const file of FILES) {
        expect(readFileSync(join(folder, file)).subarray(0, 18).toString()).toBe(
          "age-encryption.org",
        );
      }
      const manifest = Manifest.parse(
        JSON.parse(readFileSync(decrypt(join(folder, "manifest.json.age")), "utf8")),
      );
      expect(manifest).toMatchObject({ schema, pgDumpMajor: 18, files: { objects: [key] } });
      expect(manifest.counts).toMatchObject({ membership: 0, question_confirmation: 0 });
      expect(await sha256File(decrypt(join(folder, "db.dump.age")))).toBe(manifest.db.sha256);
      expect(await sha256File(decrypt(join(folder, "files.tar.age")))).toBe(manifest.files.sha256);
    });
  });

  // Cubre: CA-PLAT-30
  it("si falla no queda una copia completa ni se borra ninguna", async () => {
    await withMigratedSchema(async (schema) => {
      const now = new Date();
      const expired = oldSnapshot(now, 31);
      const broken = config(schema);

      await expect(
        runBackup({ ...broken, s3: { ...broken.s3, bucket: `no-existe-${sandbox.prefix}` } }, now),
      ).rejects.toThrow(/^Falla rclone \(código \d+\)$/);

      expect(readdirSync(sandbox.dest)).toEqual([expired]);
      expect(existsSync(join(sandbox.dest, snapshotName(now), "manifest.json.age"))).toBe(false);
    });
  });

  // Cubre: CA-PLAT-30
  it("tras una copia correcta borra solo las de más de 30 días", async () => {
    await withMigratedSchema(async (schema) => {
      const now = new Date();
      const expired = oldSnapshot(now, 31);
      const kept = [oldSnapshot(now, 30), oldSnapshot(now, 29)];
      mkdirSync(join(sandbox.dest, "ajena"));
      writeFileSync(join(sandbox.dest, "ajena", "nota"), "ficticia");

      const result = await runBackup(config(schema), now);

      expect(result.pruned).toEqual([expired]);
      expect(readdirSync(sandbox.dest).sort()).toEqual([...kept, result.snapshot, "ajena"].sort());
    });
  });
});

// Cubre: CA-PLAT-29
describe("CLI", () => {
  it("copia con la imagen runtime sin imprimir secretos", async () => {
    await withMigratedSchema(async (schema) => {
      const result = spawnSync(
        process.execPath,
        [runtimePath("apps/server/dist/backup/cli.js"), "backup"],
        {
          cwd: runtimePath(""),
          encoding: "utf8",
          env: { ...sandbox.env, NODE_ENV: "test", DB_SCHEMA: schema },
        },
      );

      expect(result.stderr).toBe("");
      expect(result.status).toBe(0);
      expect(result.stdout).toMatch(
        /^OK: copia \d{8}T\d{6}Z, \d+ ficheros, 0 caducadas borradas\n$/,
      );
      const [snapshot = ""] = readdirSync(sandbox.dest);
      expect(readdirSync(join(sandbox.dest, snapshot)).sort()).toEqual(FILES);
      for (const secret of [databaseUrl, sandbox.s3.accessKeyId, sandbox.s3.secretAccessKey]) {
        expect(result.stdout).not.toContain(secret);
      }
    });
  });
});
