// Registro de cada solicitud de enlace: qué pasa y por qué, sin datos personales.
import { sql } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { emailFingerprint } from "../src/auth/mail-log.js";
import { type Harness, uniqueEmail, withAuth } from "./support/auth.js";
import {
  captureLogs,
  closedPort,
  FAKE_SMTP_PASSWORD,
  FAKE_SMTP_USER,
  type LogLine,
  REJECTION_TOKEN,
  startFakeSmtp,
} from "./support/smtp.js";

type Logs = ReturnType<typeof captureLogs>;

const TRACE = ["email", "event", "requestId"];

const smtpUrlTo = (port: number) =>
  `smtp://${FAKE_SMTP_USER}:${FAKE_SMTP_PASSWORD}@127.0.0.1:${port}?ignoreTLS=true`;

const byEvent = (logs: Logs, event: string) =>
  logs.lines().filter((line) => line.fields.event === event);

const keys = (line: LogLine) => Object.keys(line.fields).sort();

/** El envío no se espera en la respuesta: se aguarda a su línea. */
async function waitFor(logs: Logs, event: string, count = 1): Promise<LogLine[]> {
  await expect.poll(() => byEvent(logs, event).length, { timeout: 20_000 }).toBe(count);
  return byEvent(logs, event);
}

/** La única línea de un suceso. */
async function single(logs: Logs, event: string): Promise<LogLine> {
  const [line] = await waitFor(logs, event);
  if (!line) throw new Error(`Falta la línea ${event}`);
  return line;
}

function expectNoSecrets(logs: Logs, emails: string[], others: string[] = []) {
  const text = JSON.stringify(logs.lines()).toLowerCase();
  const forbidden = [
    ...emails,
    ...emails.map((email) => email.split("@")[0] ?? email),
    "/acceso/entrar",
    "#token=",
    "smtp://",
    FAKE_SMTP_USER,
    FAKE_SMTP_PASSWORD,
    REJECTION_TOKEN,
    ...others,
  ];
  for (const value of forbidden) expect(text).not.toContain(value.toLowerCase());
}

async function withLogs(
  fn: (h: Harness, logs: Logs) => Promise<void>,
  options?: { smtpUrl?: string },
) {
  await withAuth(async (h) => {
    const logs = captureLogs();
    try {
      await fn(h, logs);
    } finally {
      logs.restore();
    }
  }, options);
}

async function withFakeSmtp(fn: (h: Harness, logs: Logs) => Promise<void>) {
  const smtp = await startFakeSmtp();
  try {
    await withLogs(fn, { smtpUrl: smtpUrlTo(smtp.port) });
  } finally {
    await smtp.close();
  }
}

async function invited(h: Harness, name: string): Promise<string> {
  const { id } = await h.hospital(`h-${name}`);
  const email = uniqueEmail(name);
  await h.invite(id, email);
  return email;
}

describe("registro del envío", () => {
  // Cubre: CA-AUT-22, CA-AUT-26
  it("aceptado: solicitud, envío y aceptación con la misma huella y requestId", async () => {
    await withLogs(async (h, logs) => {
      const email = await invited(h, "aceptado");

      expect(await h.requestLink(email.toUpperCase())).toBe(202);
      const accepted = await single(logs, "mail.accepted");
      const requested = await single(logs, "mail.requested");
      const sending = await single(logs, "mail.sending");

      const trace = { email: emailFingerprint(email), requestId: requested.fields.requestId };
      for (const line of [requested, sending, accepted]) {
        expect(line.fields).toMatchObject(trace);
        expect(line.level).toBe("info");
      }
      expect(keys(requested)).toEqual(TRACE);
      expect(keys(sending)).toEqual(TRACE);
      expect(keys(accepted)).toEqual(
        [...TRACE, "durationMs", "messageId", "response"].sort(),
      );
      expect(accepted.fields.response).toMatch(/^250/);
      expect(accepted.message).toBe("enlace aceptado por el servidor de correo");

      expectNoSecrets(logs, [email], [await h.waitForToken(email)]);
    });
  });

  // Cubre: CA-AUT-23, CA-AUT-26
  it("sin acceso: dice que no se envía y responde 202", async () => {
    await withLogs(async (h, logs) => {
      const email = uniqueEmail("desconocido");

      expect(await h.requestLink(email)).toBe(202);
      const line = await single(logs, "mail.no_access");

      expect(keys(line)).toEqual(TRACE);
      expect(line.fields).toMatchObject({
        email: emailFingerprint(email),
        requestId: (await single(logs, "mail.requested")).fields.requestId,
      });
      expect(byEvent(logs, "mail.sending")).toHaveLength(0);
      expectNoSecrets(logs, [email]);
    });
  });

  // Cubre: CA-AUT-24, CA-AUT-26
  it("límite por correo: indica «correo» y responde 429", async () => {
    await withLogs(async (h, logs) => {
      const email = uniqueEmail("repetido");
      for (let i = 0; i < 5; i += 1) expect(await h.requestLink(email)).toBe(202);
      await waitFor(logs, "mail.no_access", 5);

      expect(await h.requestLink(email)).toBe(429);
      const line = await single(logs, "mail.rate_limited");

      expect(line.level).toBe("warn");
      expect(keys(line)).toEqual([...TRACE, "limit"].sort());
      expect(line.fields).toMatchObject({ email: emailFingerprint(email), limit: "correo" });
      expectNoSecrets(logs, [email]);
    });
  });

  // Cubre: CA-AUT-24, CA-AUT-26
  it("límite por IP: indica «ip» y responde 429", async () => {
    await withLogs(async (h, logs) => {
      const from = { "x-real-ip": "192.0.2.1" };
      const emails = Array.from({ length: 21 }, () => uniqueEmail("rafaga"));
      for (const email of emails.slice(0, 20)) {
        expect(await h.requestLink(email, from)).toBe(202);
      }
      await waitFor(logs, "mail.no_access", 20);

      expect(await h.requestLink(emails[20] ?? "", from)).toBe(429);
      const line = await single(logs, "mail.rate_limited");

      expect(keys(line)).toEqual([...TRACE, "limit"].sort());
      expect(line.fields.limit).toBe("ip");
      expectNoSecrets(logs, emails, ["192.0.2.1"]);
    });
  });

  // Cubre: CA-AUT-25, CA-AUT-26
  it("servidor inaccesible: fase «enviar» y código del error", async () => {
    const smtpUrl = smtpUrlTo(await closedPort());
    await withLogs(
      async (h, logs) => {
        const email = await invited(h, "inaccesible");

        expect(await h.requestLink(email)).toBe(202);
        const line = await single(logs, "mail.failed");

        expect(line.level).toBe("error");
        expect(keys(line)).toEqual([...TRACE, "durationMs", "error", "stage"].sort());
        expect(line.fields.stage).toBe("enviar");
        expect(line.fields.error).toMatchObject({ code: expect.stringMatching(/^E[A-Z]+$/) });
        expectNoSecrets(logs, [email], [smtpUrl]);
      },
      { smtpUrl },
    );
  });

  // Cubre: CA-AUT-25, CA-AUT-26
  it("mensaje rechazado: fase, código, orden y 550", async () => {
    await withFakeSmtp(async (h, logs) => {
      const email = await invited(h, "rechazado");

      expect(await h.requestLink(email)).toBe(202);
      const line = await single(logs, "mail.failed");

      expect(keys(line)).toEqual([...TRACE, "durationMs", "error", "stage"].sort());
      expect(line.fields.stage).toBe("enviar");
      expect(line.fields.error).toMatchObject({
        code: "EENVELOPE",
        command: "RCPT TO",
        responseCode: 550,
        message: expect.stringContaining("rechazado"),
      });
      expectNoSecrets(logs, [email]);
    });
  });

  // Cubre: CA-AUT-25, CA-AUT-26
  it("fallo antes de enviar: fase «guardar enlace» sin la consulta", async () => {
    await withLogs(async (h, logs) => {
      const email = await invited(h, "sintabla");
      // El esquema temporal va primero en el `search_path`.
      await h.db.execute(sql`alter table magic_link rename to magic_link_oculta`);

      expect(await h.requestLink(email)).toBe(202);
      const line = await single(logs, "mail.failed");

      expect(keys(line)).toEqual([...TRACE, "durationMs", "error", "stage"].sort());
      expect(line.fields.stage).toBe("guardar enlace");
      expect(line.fields.error).toMatchObject({ code: "42P01" });
      expect(byEvent(logs, "mail.sending")).toHaveLength(0);
      const text = JSON.stringify(logs.lines());
      expect(text).not.toMatch(/[0-9a-f]{64}/);
      expect(text).not.toContain("insert into");
      expectNoSecrets(logs, [email]);
    });
  });

  // Cubre: CA-AUT-26
  it("sin datos personales ni secretos en ningún resultado", async () => {
    await withFakeSmtp(async (h, logs) => {
      const rejected = await invited(h, "privado");
      const unknown = uniqueEmail("ajeno");

      expect(await h.requestLink(unknown)).toBe(202);
      expect(await h.requestLink(rejected)).toBe(202);
      await single(logs, "mail.no_access");
      await single(logs, "mail.failed");
      for (let i = 0; i < 4; i += 1) expect(await h.requestLink(unknown)).toBe(202);
      await waitFor(logs, "mail.no_access", 5);
      expect(await h.requestLink(unknown)).toBe(429);

      expectNoSecrets(logs, [rejected, unknown]);
    });
  });
});
