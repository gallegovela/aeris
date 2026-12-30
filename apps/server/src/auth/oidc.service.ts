// Inicio y vuelta del acceso con un proveedor externo, y su registro. Del registro
// nunca salen correos, códigos, tokens, secretos, la URL ni el mensaje de error.
import type { SsoError } from "@aeris/shared";
import type { AppDeps } from "../app.js";
import { logger } from "../logger.js";
import { emailFingerprint, sanitize } from "./mail-log.js";
import { type OidcFlow, OIDC_TTL_MS } from "./oidc-flow.js";
import type { ExternalProvider } from "./oidc.js";
import { openSession } from "./open-session.js";
import { allowOidc } from "./rate-limit.js";
import { newToken } from "./tokens.js";

export type OidcDeps = Pick<AppDeps, "db" | "appUrl"> & { now: () => Date };

/** Códigos con los que un proveedor avisa de que la persona no ha autorizado. */
const CANCELLED = ["access_denied", "user_cancelled_login", "user_cancelled_authorize"];

type Stage = "iniciar" | "canjear" | "sesion";

interface Failure {
  name: string;
  code?: string;
  oauthError?: string;
}

// Rutas relativas fijas: no hay redirección abierta.
const back = (error: SsoError) => `/acceso?error=${error}`;

const redirectUri = (appUrl: string, provider: string) =>
  `${new URL(appUrl).origin}/api/auth/oidc/${provider}/callback`;

function describeFailure(error: unknown, secrets: readonly string[]): Failure {
  if (!(error instanceof Error)) return { name: "unknown" };
  const details = error as Error & { code?: unknown; error?: unknown };
  const cause = details.cause;
  const causeCode =
    typeof cause === "object" && cause !== null && "code" in cause ? cause.code : undefined;
  const code = details.code ?? causeCode;

  const failure: Failure = { name: sanitize(details.name, secrets) };
  if (typeof code === "string") failure.code = sanitize(code, secrets);
  if (typeof details.error === "string") failure.oauthError = sanitize(details.error, secrets);
  return failure;
}

function logFailed(provider: ExternalProvider, stage: Stage, error: Failure): void {
  logger.error(
    { event: "sso.failed", provider: provider.id, stage, error },
    "no se ha podido completar el acceso externo",
  );
}

function logRejected(
  provider: ExternalProvider,
  reason: Exclude<SsoError, "fallo"> | "estado",
  email?: string,
): void {
  logger.info(
    {
      event: "sso.rejected",
      provider: provider.id,
      reason,
      ...(email ? { email: emailFingerprint(email) } : {}),
    },
    "acceso con proveedor externo rechazado",
  );
}

/** A dónde redirigir y, si va al proveedor, el intento que hay que recordar. */
export async function startLogin(
  deps: OidcDeps,
  provider: ExternalProvider,
  ip: string,
): Promise<{ location: string; flow?: OidcFlow }> {
  const now = deps.now();
  if (!(await allowOidc(deps.db, "start", ip, now))) {
    logRejected(provider, "limite");
    return { location: back("limite") };
  }

  const flow: OidcFlow = {
    provider: provider.id,
    state: newToken().token,
    ...(provider.nonce ? { nonce: newToken().token } : {}),
    ...(provider.pkce ? { codeVerifier: newToken().token } : {}),
    expiresAt: now.getTime() + OIDC_TTL_MS,
  };
  try {
    const url = await provider.authorizationUrl(flow, redirectUri(deps.appUrl, provider.id));
    return { location: url.href, flow };
  } catch (error) {
    logFailed(provider, "iniciar", describeFailure(error, provider.secrets));
    return { location: back("fallo") };
  }
}

/** La persona está navegando: cualquier fallo del intercambio vuelve a `/acceso`. */
export async function finishLogin(
  deps: OidcDeps,
  provider: ExternalProvider,
  input: {
    flow: OidcFlow | null;
    /** Consulta de la vuelta, con su `?`. */
    search: string;
    previousSession: string | undefined;
    ip: string;
  },
): Promise<{ location: string; session?: string }> {
  const now = deps.now();
  if (!(await allowOidc(deps.db, "callback", input.ip, now))) {
    logRejected(provider, "limite");
    return { location: back("limite") };
  }

  const { flow, search } = input;
  const query = new URLSearchParams(search);
  if (!flow || flow.provider !== provider.id || query.get("state") !== flow.state) {
    logRejected(provider, "estado");
    return { location: back("fallo") };
  }

  const providerError = query.get("error");
  if (providerError !== null) {
    if (CANCELLED.includes(providerError)) {
      logRejected(provider, "cancelado");
      return { location: back("cancelado") };
    }
    logFailed(provider, "canjear", {
      name: "ProviderError",
      oauthError: sanitize(providerError, provider.secrets),
    });
    return { location: back("fallo") };
  }

  let email: string | null;
  try {
    const callbackUrl = new URL(redirectUri(deps.appUrl, provider.id) + search);
    email = await provider.verifiedEmail(callbackUrl, flow);
  } catch (error) {
    logFailed(provider, "canjear", describeFailure(error, provider.secrets));
    return { location: back("fallo") };
  }
  if (email === null) {
    logRejected(provider, "sin_correo");
    return { location: back("sin_correo") };
  }

  const verified = email;
  const created = newToken();
  let opened: boolean;
  try {
    opened = await deps.db.transaction((tx) =>
      openSession(tx, {
        email: verified,
        previousSession: input.previousSession,
        sessionHash: created.hash,
        now,
      }),
    );
  } catch (error) {
    logFailed(provider, "sesion", describeFailure(error, provider.secrets));
    return { location: back("fallo") };
  }
  if (!opened) {
    logRejected(provider, "sin_acceso", verified);
    return { location: back("sin_acceso") };
  }

  logger.info(
    { event: "sso.ok", provider: provider.id, email: emailFingerprint(verified) },
    "acceso con proveedor externo",
  );
  return { location: "/inicio", session: created.token };
}
