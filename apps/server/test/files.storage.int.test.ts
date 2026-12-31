// Garage real, en el bucket del entorno: solo se borran los objetos propios (RF-FIL-08).
import { randomBytes, randomUUID } from "node:crypto";
import { GetObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import { createS3Storage, type FileStorage } from "../src/files/storage.js";
import { testResolver } from "./support/actors.js";
import { PROOF_TEXT, pdfFile, uploadForm } from "./support/files.js";
import { TEST_KEY } from "./support/files-app.js";
import { type Fixture, withFixture } from "./support/fixtures.js";

const env = (name: string) => process.env[name] ?? "";

const config = () => ({
  endpoint: env("S3_ENDPOINT"),
  region: env("S3_REGION"),
  bucket: env("S3_BUCKET"),
  accessKeyId: env("S3_ACCESS_KEY_ID"),
  secretAccessKey: env("S3_SECRET_ACCESS_KEY"),
});

/** El objeto tal como está en el bucket, sin pasar por la aplicación. */
async function rawObject(key: string): Promise<Buffer> {
  const { endpoint, region, bucket, accessKeyId, secretAccessKey } = config();
  const s3 = new S3Client({
    endpoint,
    region,
    forcePathStyle: true,
    requestChecksumCalculation: "WHEN_REQUIRED",
    responseChecksumValidation: "WHEN_REQUIRED",
    credentials: { accessKeyId, secretAccessKey },
  });
  const { Body } = await s3.send(new GetObjectCommand({ Bucket: bucket, Key: key }));
  return Buffer.from((await Body?.transformToByteArray()) ?? []);
}

const appFor = (f: Fixture, storage: FileStorage) =>
  createApp({
    db: f.db,
    checkDb: async () => true,
    checkStorage: () => storage.ping(),
    resolveActor: testResolver({ owner: f.owner }),
    mailer: { sendMagicLink: async () => ({}), sendInvitation: async () => ({}) },
    appUrl: "http://localhost:3000",
    files: { storage, encryptionKey: TEST_KEY },
  });

describe("almacén real", () => {
  // Cubre: CA-FIL-06
  it("el justificante queda cifrado y con prefijo del hospital", async () => {
    await withFixture(async (f) => {
      const storage = createS3Storage(config());
      const created: string[] = [];
      const app = appFor(f, {
        ...storage,
        put: async (key, data, mime) => {
          created.push(key);
          await storage.put(key, data, mime);
        },
      });
      const headers = { "x-test-actor": "owner" };
      const pdf = pdfFile();
      try {
        const response = await app.request("/api/files/proofs", {
          method: "POST",
          headers,
          body: uploadForm(pdf),
        });
        expect(response.status).toBe(201);
        const { id } = (await response.json()) as { id: string };

        const [key] = created;
        expect(key).toBe(`${f.hospitalId}/${id}`);
        const raw = await rawObject(key ?? "");
        expect(raw.includes(PROOF_TEXT)).toBe(false);
        expect(raw.includes("%PDF")).toBe(false);

        const read = await app.request(`/api/files/${id}`, { headers });
        expect(Buffer.from(await read.arrayBuffer()).equals(pdf)).toBe(true);
      } finally {
        for (const key of created) await storage.remove(key);
      }
    });
  });

  // Cubre: CA-FIL-08
  it("roundtrip idéntico y almacén sano", async () => {
    await withFixture(async (f) => {
      const storage = createS3Storage(config());
      const key = `${f.hospitalId}/${randomUUID()}`;
      const data = randomBytes(256 * 1024);
      try {
        await storage.put(key, data, "application/octet-stream");
        expect((await storage.get(key)).equals(data)).toBe(true);

        const health = await appFor(f, storage).request("/api/health");
        expect(await health.json()).toMatchObject({ storage: "up" });
      } finally {
        await storage.remove(key);
      }
      await expect(storage.get(key)).rejects.toThrow();
    });
  });
});
