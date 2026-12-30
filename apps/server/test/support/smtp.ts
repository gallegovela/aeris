// SMTP falso que rechaza al destinatario repitiendo datos sensibles, puerto sin
// escucha y captura del registro (el `logger` está en `silent` en test).
import { once } from "node:events";
import { type AddressInfo, createServer, type Socket } from "node:net";
import { vi } from "vitest";
import { logger } from "../../src/logger.js";

export const FAKE_SMTP_USER = "usuario-ficticio";
export const FAKE_SMTP_PASSWORD = "clave-ficticia";
/** Token inventado que el servidor falso mete en su rechazo (43 caracteres). */
export const REJECTION_TOKEN = "T".repeat(43);

function reply(command: string): string {
  const recipient = /^RCPT TO:<([^>]*)>/i.exec(command)?.[1];
  if (recipient !== undefined) {
    return (
      `550 5.1.1 ${recipient} usuario ${FAKE_SMTP_USER} clave ${FAKE_SMTP_PASSWORD} ` +
      `rechazado, ver http://aeris-web:3000/acceso/entrar#token=${REJECTION_TOKEN}`
    );
  }
  if (/^EHLO/i.test(command)) return "250-fake\r\n250 AUTH PLAIN";
  if (/^AUTH PLAIN/i.test(command)) return "235 2.7.0 ok";
  if (/^(MAIL FROM|RSET)/i.test(command)) return "250 2.0.0 ok";
  if (/^QUIT/i.test(command)) return "221 2.0.0 adiós";
  return "502 5.5.1 no admitido";
}

export async function startFakeSmtp(): Promise<{ port: number; close(): Promise<void> }> {
  const sockets = new Set<Socket>();
  const server = createServer((socket) => {
    sockets.add(socket);
    socket.on("close", () => sockets.delete(socket));
    socket.on("error", () => socket.destroy());
    socket.write("220 fake ESMTP\r\n");
    let pending = "";
    socket.on("data", (chunk: Buffer) => {
      const lines = (pending + chunk.toString()).split("\r\n");
      pending = lines.pop() ?? "";
      for (const line of lines) {
        socket.write(`${reply(line)}\r\n`);
        if (/^QUIT/i.test(line)) socket.end();
      }
    });
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const { port } = server.address() as AddressInfo;
  return {
    port,
    async close() {
      for (const socket of sockets) socket.destroy();
      server.close();
      await once(server, "close");
    },
  };
}

/** Un puerto libre en el que no escucha nadie. */
export async function closedPort(): Promise<number> {
  const server = createServer().listen(0, "127.0.0.1");
  await once(server, "listening");
  const { port } = server.address() as AddressInfo;
  server.close();
  await once(server, "close");
  return port;
}

type Level = "info" | "warn" | "error";

export interface LogLine {
  level: Level;
  fields: Record<string, unknown>;
  message: string;
}

export function captureLogs(): { lines(): LogLine[]; restore(): void } {
  const captured: LogLine[] = [];
  const spies = (["info", "warn", "error"] as const).map((level) =>
    vi.spyOn(logger, level).mockImplementation(((
      fields: Record<string, unknown>,
      message?: string,
    ) => {
      captured.push({ level, fields, message: message ?? "" });
    }) as typeof logger.info),
  );
  return {
    lines: () => [...captured],
    restore: () => {
      for (const spy of spies) spy.mockRestore();
    },
  };
}
