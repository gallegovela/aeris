// Registro del envío de correos de acceso (design.md §Registro del envío). Nada de
// lo que sale de aquí lleva direcciones, tokens, URL ni credenciales.
import { randomBytes } from "node:crypto";
import { logger } from "../logger.js";
import type { SmtpMailer } from "./mailer.js";
import { hashToken } from "./tokens.js";

const MAX_TEXT = 300;
const MIN_SECRET = 3;

/** Permite seguir un correo concreto sin escribirlo. */
export function emailFingerprint(email: string): string {
  return hashToken(email.toLowerCase()).slice(0, 8);
}

export function newRequestId(): string {
  return randomBytes(8).toString("hex");
}

export interface MailTrace {
  /** Huella del correo, nunca la dirección. */
  email: string;
  requestId: string;
}

export interface SmtpSummary {
  parsed: boolean;
  host?: string;
  port?: number;
  secure?: boolean;
  hasCredentials?: boolean;
}

/**
 * `null` si la URL no es fiable: un `#`, `/` o `?` sin codificar en la contraseña
 * no hace fallar el análisis, sino que convierte un trozo de ella en servidor.
 */
function reliableUrl(smtpUrl: string): URL | null {
  let url: URL;
  try {
    url = new URL(smtpUrl);
  } catch {
    return null;
  }
  if (url.protocol !== "smtp:" && url.protocol !== "smtps:") return null;
  if (!url.hostname) return null;
  if ([url.pathname, url.search, url.hash].some((part) => part.includes("@"))) return null;
  if (smtpUrl.includes("@") && !url.username) return null;
  return url;
}

export function describeSmtpUrl(smtpUrl: string): SmtpSummary {
  const url = reliableUrl(smtpUrl);
  if (!url) return { parsed: false };
  const secure = url.protocol === "smtps:" || url.searchParams.get("secure") === "true";
  return {
    parsed: true,
    host: url.hostname,
    port: url.port ? Number(url.port) : secure ? 465 : 587,
    secure,
    hasCredentials: url.username !== "",
  };
}

/** Usuario y contraseña sacados por texto: entre `://` y el último `@`. */
function credentialsByText(smtpUrl: string): string[] {
  const scheme = smtpUrl.indexOf("://");
  const at = smtpUrl.lastIndexOf("@");
  if (scheme < 0 || at < scheme + 3) return [];
  const credentials = smtpUrl.slice(scheme + 3, at);
  const colon = credentials.indexOf(":");
  if (colon < 0) return [credentials];
  return [credentials.slice(0, colon), credentials.slice(colon + 1)];
}

function decoded(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

export function smtpSecrets(smtpUrl: string): string[] {
  const url = reliableUrl(smtpUrl);
  const credentials = url ? [url.username, url.password] : credentialsByText(smtpUrl);
  const values = [smtpUrl, ...credentials.flatMap((value) => [value, decoded(value)])];
  return [...new Set(values)].filter((value) => value.length >= MIN_SECRET);
}

/** La parte local también: una respuesta que solo la cite escribiría un nombre. */
export function addressSecrets(address: string): string[] {
  const local = address.slice(0, address.lastIndexOf("@"));
  return local.length >= MIN_SECRET ? [address, local] : [address];
}

export function sanitize(text: string, secrets: readonly string[] = []): string {
  let result = text;
  for (const secret of [...secrets].sort((a, b) => b.length - a.length)) {
    if (!secret) continue;
    const literal = secret.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    result = result.replace(new RegExp(literal, "gi"), "[oculto]");
  }
  return (
    result
      .replace(/[a-z][a-z0-9+.-]*:\/\/\S+/gi, "[url]")
      .replace(/token=[^\s&"'<>]+/gi, "token=[oculto]")
      .replace(/[^\s<>"'(),;:]+@[^\s<>"'(),;:]+/g, "[correo]")
      // Tokens, hashes y credenciales en base64.
      .replace(/[A-Za-z0-9+/_=-]{24,}/g, "[oculto]")
      .replace(/\s+/g, " ")
      // Al final, para no dejar medio secreto.
      .slice(0, MAX_TEXT)
  );
}

export interface MailDiagnostic {
  name: string;
  code?: string;
  command?: string;
  responseCode?: number;
  message?: string;
}

type ErrorDetails = Error & {
  code?: unknown;
  command?: unknown;
  responseCode?: unknown;
  response?: unknown;
};

export function diagnose(
  error: unknown,
  secrets: readonly string[] = [],
  options: { omitMessage?: boolean } = {},
): MailDiagnostic {
  if (!(error instanceof Error)) return { name: "unknown" };

  let source: ErrorDetails = error;
  let omitMessage = options.omitMessage ?? false;
  // El mensaje del error de consulta de Drizzle lleva los parámetros.
  if ("query" in error && "params" in error) {
    if (error.cause instanceof Error) source = error.cause;
    else omitMessage = true;
  }

  const { name, code, command, responseCode, response, message } = source;
  const diagnostic: MailDiagnostic = { name: sanitize(name, secrets) };
  if (typeof code === "string") diagnostic.code = sanitize(code, secrets);
  if (typeof command === "string") diagnostic.command = sanitize(command, secrets);
  if (typeof responseCode === "number") diagnostic.responseCode = responseCode;
  if (!omitMessage) {
    diagnostic.message = sanitize(typeof response === "string" ? response : message, secrets);
  }
  return diagnostic;
}

/** Registra la configuración de correo y si el servidor responde. No rechaza nunca. */
export async function checkMail(deps: {
  mailer: SmtpMailer;
  smtpUrl: string;
  appUrl: string;
}): Promise<void> {
  const summary = describeSmtpUrl(deps.smtpUrl);
  const fields = { ...summary, appOrigin: new URL(deps.appUrl).origin };
  logger.info({ event: "mail.config", ...fields }, "configuración de correo");
  try {
    await deps.mailer.verify();
    logger.info({ event: "mail.verify_ok", ...fields }, "servidor de correo verificado");
  } catch (error) {
    logger.error(
      {
        event: "mail.verify_failed",
        ...fields,
        error: diagnose(error, smtpSecrets(deps.smtpUrl), { omitMessage: !summary.parsed }),
      },
      "no se ha podido verificar el servidor de correo",
    );
  }
}
