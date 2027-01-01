// Arranque de la imagen `runtime` sin clave de cifrado o con una no válida.
import { spawn } from "node:child_process";
import { once } from "node:events";
import {
  createDb,
  createPool,
  createSession,
  enrollment,
  ensureAccount,
  file,
  findCourses,
  insertHospitalWithAdmins,
  membership,
  runMigrations,
  uuidv7,
} from "@aeris/db";
import { describe, expect, it } from "vitest";
import { withTempSchema } from "../../../packages/db/src/testing/temp-schema.js";
import { SESSION_COOKIE, sessionExpiry } from "../src/auth/session.js";
import { newToken } from "../src/auth/tokens.js";
import { createS3Storage } from "../src/files/storage.js";
import { runtimePath } from "./runtime.js";
import { pdfFile, pngImage, uploadForm } from "./support/files.js";
import { closedPort } from "./support/smtp.js";

const env = (name: string) => process.env[name] ?? "";

const INVALID_KEY = "clave-ficticia-no-valida";

async function health(base: string): Promise<number | null> {
  try {
    return (await fetch(`${base}/api/health`)).status;
  } catch {
    return null;
  }
}

// Cubre: CA-FIL-11
describe("arranque sin clave de cifrado", () => {
  it.each([
    ["", "files.key_missing"],
    [INVALID_KEY, "files.key_invalid"],
  ])("con FILE_ENC_KEY «%s» está sano y solo fallan los justificantes", async (key, event) => {
    await withTempSchema(async (schema) => {
      const databaseUrl = env("DATABASE_URL");
      await runMigrations(databaseUrl, schema);
      const pool = createPool(databaseUrl, schema);
      const storage = createS3Storage({
        endpoint: env("S3_ENDPOINT"),
        region: env("S3_REGION"),
        bucket: env("S3_BUCKET"),
        accessKeyId: env("S3_ACCESS_KEY_ID"),
        secretAccessKey: env("S3_SECRET_ACCESS_KEY"),
      });
      const db = createDb(pool);
      try {
        // Un residente, que sube el justificante, y un administrador, la imagen.
        const { hospitalId } = await db.transaction((tx) =>
          insertHospitalWithAdmins(tx, {
            name: "Hospital ficticio",
            slug: "arranque",
            adminEmails: ["admin1@fixture.example", "admin2@fixture.example"],
          }),
        );
        const [course] = await findCourses(db, hospitalId);
        if (!course) throw new Error("El hospital no tiene cursos");
        const residentId = uuidv7();
        const residentAccount = await db.transaction((tx) =>
          ensureAccount(tx, "residente@fixture.example"),
        );
        await db.insert(membership).values({
          id: residentId,
          hospitalId,
          accountId: residentAccount,
          alias: "residente",
          status: "active",
        });
        await db.insert(enrollment).values({
          id: uuidv7(),
          hospitalId,
          membershipId: residentId,
          itineraryId: course.itineraryId,
          courseId: course.id,
          role: "resident",
        });
        const adminAccount = await db.transaction((tx) =>
          ensureAccount(tx, "admin1@fixture.example"),
        );

        // Sesión real, con la membresía que se resuelve sola por ser la única.
        const cookieFor = async (accountId: string) => {
          const { token, hash } = newToken();
          const now = new Date();
          await createSession(db, {
            idHash: hash,
            accountId,
            active: null,
            createdAt: now,
            expiresAt: sessionExpiry(now, now),
            lastSeenAt: now,
          });
          return `${SESSION_COOKIE}=${token}`;
        };
        const resident = await cookieFor(residentAccount);
        const admin = await cookieFor(adminAccount);

        const port = await closedPort();
        const base = `http://127.0.0.1:${port}`;
        const child = spawn(process.execPath, [runtimePath("apps/server/dist/index.js")], {
          cwd: runtimePath(""),
          env: {
            ...process.env,
            NODE_ENV: "production",
            DB_SCHEMA: schema,
            PORT: String(port),
            FILE_ENC_KEY: key,
          },
        });
        let output = "";
        child.stdout.on("data", (chunk: Buffer) => (output += chunk.toString()));
        child.stderr.on("data", (chunk: Buffer) => (output += chunk.toString()));
        const exited = once(child, "exit");
        try {
          await expect.poll(() => health(base), { timeout: 80_000, interval: 500 }).toBe(200);

          const upload = (path: string, cookie: string, body: FormData) =>
            fetch(`${base}${path}`, { method: "POST", headers: { cookie }, body });

          const proof = await upload("/api/files/proofs", resident, uploadForm(pdfFile()));
          expect(proof.status).toBe(503);
          expect(await proof.json()).toMatchObject({ error: "FileEncryptionUnavailable" });
          expect(await db.select().from(file)).toEqual([]);

          const image = await upload(
            "/api/files/images",
            admin,
            uploadForm(await pngImage(), { purpose: "question_image" }),
          );
          expect(image.status).toBe(201);
          // La única fila es la imagen: el justificante no dejó nada.
          expect((await db.select().from(file)).map((row) => row.purpose)).toEqual([
            "question_image",
          ]);

          await expect.poll(() => output).toContain(`"event":"${event}"`);
          expect(output).not.toContain(INVALID_KEY);
        } finally {
          child.kill("SIGTERM");
          await exited;
          // Las filas dicen qué objetos ha creado la aplicación.
          for (const row of await db.select().from(file)) await storage.remove(row.storageKey);
        }
      } finally {
        await pool.end();
      }
    });
  });
});
