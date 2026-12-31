// Utilidades de las pruebas de copias: claves de `age`, objetos propios en el
// bucket del entorno y la configuración de una copia a un directorio temporal.
import { execFileSync } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { loadBackupConfig } from "../../src/backup/config.js";

export function createBackupSandbox() {
  const dir = mkdtempSync(join(tmpdir(), "aeris-copias-"));
  const dest = join(dir, "destino");
  const identityFile = join(dir, "key.txt");
  execFileSync("age-keygen", ["-o", identityFile], { stdio: "ignore" });
  const recipient = execFileSync("age-keygen", ["-y", identityFile], { encoding: "utf8" }).trim();

  const env = { ...process.env, BACKUP_DEST: dest, BACKUP_AGE_RECIPIENT: recipient };
  const config = (schema: string) => loadBackupConfig({ ...env, DB_SCHEMA: schema });

  const { s3 } = config("public");
  const client = new S3Client({
    endpoint: s3.endpoint,
    region: s3.region,
    forcePathStyle: true,
    credentials: { accessKeyId: s3.accessKeyId, secretAccessKey: s3.secretAccessKey },
  });
  const prefix = `test-backup-${randomUUID()}`;
  const keys: string[] = [];

  return {
    dir,
    dest,
    identityFile,
    recipient,
    env,
    prefix,
    s3,
    config,
    async upload(path: string, body: string): Promise<string> {
      const key = `${prefix}/${path}`;
      keys.push(key);
      await client.send(new PutObjectCommand({ Bucket: s3.bucket, Key: key, Body: body }));
      return key;
    },
    async sha256Of(key: string): Promise<string> {
      const object = await client.send(new GetObjectCommand({ Bucket: s3.bucket, Key: key }));
      const bytes = await object.Body?.transformToByteArray();
      if (!bytes) throw new Error("Objeto sin contenido");
      return createHash("sha256").update(bytes).digest("hex");
    },
    /** Borra solo los objetos subidos por esta prueba. */
    async deleteObjects(): Promise<void> {
      for (const key of keys) {
        await client.send(new DeleteObjectCommand({ Bucket: s3.bucket, Key: key }));
      }
    },
    async cleanup(): Promise<void> {
      await this.deleteObjects();
      client.destroy();
      rmSync(dir, { recursive: true, force: true });
    },
  };
}
