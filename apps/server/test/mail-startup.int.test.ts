// Comprobación del servidor de correo al arrancar, con la imagen `runtime` y su
// registro real.
import { spawn } from "node:child_process";
import { once } from "node:events";
import { setTimeout as sleep } from "node:timers/promises";
import { describe, expect, it } from "vitest";
import { withTempSchema } from "../../../packages/db/src/testing/temp-schema.js";
import { runtimePath } from "./runtime.js";
import { closedPort, FAKE_SMTP_PASSWORD, FAKE_SMTP_USER } from "./support/smtp.js";

type Line = Record<string, unknown>;

function jsonLines(output: string): Line[] {
  return output
    .split("\n")
    .filter((line) => line.startsWith("{") && line.endsWith("}"))
    .map((line) => JSON.parse(line) as Line);
}

async function health(port: number): Promise<number | null> {
  try {
    return (await fetch(`http://127.0.0.1:${port}/api/health`)).status;
  } catch {
    return null;
  }
}

/** Arranca la aplicación y espera al resultado de la verificación y a la salud. */
async function start(smtpUrl: string) {
  let result: { output: string; lines: Line[]; status: number | null } | undefined;
  await withTempSchema(async (schema) => {
    const port = await closedPort();
    const child = spawn(process.execPath, [runtimePath("apps/server/dist/index.js")], {
      cwd: runtimePath(""),
      env: {
        ...process.env,
        NODE_ENV: "production",
        DB_SCHEMA: schema,
        PORT: String(port),
        SMTP_URL: smtpUrl,
      },
    });
    let output = "";
    child.stdout.on("data", (chunk: Buffer) => (output += chunk.toString()));
    child.stderr.on("data", (chunk: Buffer) => (output += chunk.toString()));
    const exited = once(child, "exit");
    try {
      let status: number | null = null;
      let verified = false;
      for (let i = 0; i < 160 && !(verified && status === 200); i += 1) {
        await sleep(500);
        status = await health(port);
        verified = jsonLines(output).some((line) =>
          String(line.event).startsWith("mail.verify_"),
        );
      }
      result = { output, lines: jsonLines(output), status };
    } finally {
      child.kill("SIGTERM");
      await exited;
    }
  });
  if (!result) throw new Error("La aplicación no se ha arrancado");
  return result;
}

const lineOf = (lines: Line[], event: string) => lines.find((line) => line.event === event);

// Cubre: CA-AUT-27
describe("verificación del servidor de correo al arrancar", () => {
  it("servidor inaccesible: registra el fallo y la aplicación responde", async () => {
    const port = await closedPort();
    const smtpUrl = `smtp://${FAKE_SMTP_USER}:${FAKE_SMTP_PASSWORD}@127.0.0.1:${port}`;

    const { output, lines, status } = await start(smtpUrl);

    expect(status).toBe(200);
    expect(lineOf(lines, "mail.config")).toMatchObject({
      parsed: true,
      host: "127.0.0.1",
      port,
      secure: false,
      hasCredentials: true,
      appOrigin: new URL(process.env.APP_URL ?? "").origin,
    });
    expect(lineOf(lines, "mail.verify_failed")).toMatchObject({
      level: 50,
      error: { code: expect.stringMatching(/^E[A-Z]+$/) },
    });
    for (const secret of [FAKE_SMTP_USER, FAKE_SMTP_PASSWORD, "smtp://"]) {
      expect(output).not.toContain(secret);
    }
  });

  it("servidor correcto: registra que está verificado", async () => {
    const { lines, status } = await start(process.env.SMTP_URL ?? "");

    expect(status).toBe(200);
    expect(lineOf(lines, "mail.config")).toMatchObject({ host: "aeris-mailpit", port: 1025 });
    expect(lineOf(lines, "mail.verify_ok")).toMatchObject({ level: 30, hasCredentials: false });
    expect(lineOf(lines, "mail.verify_failed")).toBeUndefined();
  });
});
