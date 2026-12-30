// Proveedor OpenID Connect simulado, sin dependencias: descubrimiento, autorización,
// canje, userinfo y claves. Los tests nunca llaman a Google ni a LinkedIn.
import { createHash, generateKeyPairSync, randomBytes, sign } from "node:crypto";
import { once } from "node:events";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";

export type Claims = Record<string, unknown>;

export interface FakeBehaviour {
  /** Dónde entrega `email` y `email_verified`; por defecto, en el ID token. */
  claimsIn?: "id_token" | "userinfo";
  nonce?: "wrong" | "omit";
  /** `authorize` vuelve con este `error` en vez de un código. */
  authorizeError?: string;
}

export interface FakeOidc {
  issuer: string;
  discoveryUrl: string;
  setUser(claims: Claims): void;
  set(behaviour: FakeBehaviour): void;
  hits: { token: number; authorize: number };
  close(): Promise<void>;
}

interface Grant {
  redirectUri: string;
  nonce: string | null;
  challenge: string | null;
  claims: Claims;
}

const base64url = (value: unknown) => Buffer.from(JSON.stringify(value)).toString("base64url");
const escape = (value: string) =>
  value.replace(/[&<>"]/g, (char) => `&#${char.charCodeAt(0)};`);

function json(response: ServerResponse, status: number, body: unknown): void {
  response.writeHead(status, { "content-type": "application/json", "cache-control": "no-store" });
  response.end(JSON.stringify(body));
}

async function formOf(request: IncomingMessage): Promise<URLSearchParams> {
  let body = "";
  for await (const chunk of request) body += String(chunk);
  return new URLSearchParams(body);
}

export async function startFakeOidc(options: {
  clientId: string;
  clientSecret: string;
  port?: number;
  /** `authorize` muestra un formulario en vez de volver directamente. */
  interactive?: boolean;
  /** Prefijo del documento de descubrimiento; con `/oauth`, la forma de LinkedIn. */
  discoveryPath?: string;
}): Promise<FakeOidc> {
  const { clientId, clientSecret, interactive = false, discoveryPath = "" } = options;
  const { privateKey, publicKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
  const jwk = { ...publicKey.export({ format: "jwk" }), kid: "fake", use: "sig", alg: "RS256" };

  let user: Claims = { sub: "sujeto-ficticio" };
  let behaviour: FakeBehaviour = {};
  let issuer = "";
  const codes = new Map<string, Grant>();
  const accessTokens = new Map<string, Claims>();
  const hits = { token: 0, authorize: 0 };

  function idToken(grant: Grant): string {
    const now = Math.floor(Date.now() / 1000);
    const { sub, ...rest } = grant.claims;
    const nonce = behaviour.nonce === "wrong" ? "otro-nonce" : grant.nonce;
    const payload = {
      iss: issuer,
      aud: clientId,
      sub,
      iat: now,
      exp: now + 300,
      ...(nonce && behaviour.nonce !== "omit" ? { nonce } : {}),
      ...(behaviour.claimsIn === "userinfo" ? {} : rest),
    };
    const content = `${base64url({ alg: "RS256", kid: "fake" })}.${base64url(payload)}`;
    return `${content}.${sign("sha256", Buffer.from(content), privateKey).toString("base64url")}`;
  }

  function redirect(response: ServerResponse, target: string, values: Claims): void {
    const url = new URL(target);
    for (const [key, value] of Object.entries(values)) url.searchParams.set(key, String(value));
    response.writeHead(302, { location: url.href });
    response.end();
  }

  /** Vuelta a la aplicación con un código de un solo uso. */
  function authorize(response: ServerResponse, query: URLSearchParams, claims: Claims): void {
    const redirectUri = query.get("redirect_uri") ?? "";
    const state = query.get("state") ?? "";
    if (behaviour.authorizeError) {
      redirect(response, redirectUri, { error: behaviour.authorizeError, state });
      return;
    }
    const code = randomBytes(24).toString("base64url");
    codes.set(code, {
      redirectUri,
      nonce: query.get("nonce"),
      challenge: query.get("code_challenge"),
      claims,
    });
    redirect(response, redirectUri, { code, state });
  }

  async function token(request: IncomingMessage, response: ServerResponse): Promise<void> {
    hits.token += 1;
    const form = await formOf(request);
    if (form.get("client_id") !== clientId || form.get("client_secret") !== clientSecret) {
      json(response, 401, { error: "invalid_client" });
      return;
    }
    const code = form.get("code") ?? "";
    const grant = codes.get(code);
    codes.delete(code);
    const verifier = form.get("code_verifier");
    const challenge = verifier
      ? createHash("sha256").update(verifier).digest("base64url")
      : null;
    if (!grant || grant.redirectUri !== form.get("redirect_uri") || grant.challenge !== challenge) {
      // Como un proveedor indiscreto: su descripción cita el secreto y un correo.
      json(response, 400, {
        error: "invalid_grant",
        error_description: `código no válido para ${String(user.email)} con ${clientSecret}`,
      });
      return;
    }
    const accessToken = randomBytes(24).toString("base64url");
    accessTokens.set(accessToken, grant.claims);
    json(response, 200, {
      access_token: accessToken,
      token_type: "Bearer",
      expires_in: 300,
      id_token: idToken(grant),
    });
  }

  async function handle(request: IncomingMessage, response: ServerResponse): Promise<void> {
    const url = new URL(request.url ?? "/", issuer);

    if (url.pathname === `${discoveryPath}/.well-known/openid-configuration`) {
      json(response, 200, {
        issuer,
        authorization_endpoint: `${issuer}/authorize`,
        token_endpoint: `${issuer}/token`,
        userinfo_endpoint: `${issuer}/userinfo`,
        jwks_uri: `${issuer}/jwks`,
        response_types_supported: ["code"],
        subject_types_supported: ["public"],
        id_token_signing_alg_values_supported: ["RS256"],
        token_endpoint_auth_methods_supported: ["client_secret_post"],
      });
    } else if (url.pathname === "/jwks") {
      json(response, 200, { keys: [jwk] });
    } else if (url.pathname === "/authorize" && request.method === "GET") {
      hits.authorize += 1;
      if (url.searchParams.get("client_id") !== clientId) {
        json(response, 400, { error: "invalid_client" });
      } else if (interactive) {
        response.writeHead(200, { "content-type": "text/html; charset=utf-8" });
        response.end(`<!doctype html><html lang="es"><meta charset="utf-8">
<form method="post" action="${escape(`/authorize${url.search}`)}">
<label>Correo <input name="email" type="email"></label>
<button name="action" value="allow">Autorizar</button>
<button name="action" value="cancel">Cancelar</button>
</form></html>`);
      } else {
        authorize(response, url.searchParams, user);
      }
    } else if (url.pathname === "/authorize" && request.method === "POST") {
      const form = await formOf(request);
      if (form.get("action") === "cancel") {
        redirect(response, url.searchParams.get("redirect_uri") ?? "", {
          error: "access_denied",
          state: url.searchParams.get("state") ?? "",
        });
      } else {
        const email = form.get("email") ?? "";
        authorize(response, url.searchParams, { sub: email, email, email_verified: true });
      }
    } else if (url.pathname === "/token" && request.method === "POST") {
      await token(request, response);
    } else if (url.pathname === "/userinfo") {
      const claims = accessTokens.get(request.headers.authorization?.split(" ")[1] ?? "");
      if (claims) json(response, 200, claims);
      else json(response, 401, { error: "invalid_token" });
    } else {
      json(response, 404, { error: "not_found" });
    }
  }

  const server = createServer((request, response) => {
    handle(request, response).catch(() => response.destroy());
  });
  server.listen(options.port ?? 0, "127.0.0.1");
  await once(server, "listening");
  issuer = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;

  return {
    issuer,
    discoveryUrl: `${issuer}${discoveryPath}/.well-known/openid-configuration`,
    setUser(claims) {
      user = { sub: "sujeto-ficticio", ...claims };
    },
    set(next) {
      behaviour = next;
    },
    hits,
    async close() {
      server.closeAllConnections();
      server.close();
      await once(server, "close");
    },
  };
}
