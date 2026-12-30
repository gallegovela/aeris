// Adaptador OpenID Connect (código de autorización). Único módulo que importa
// `openid-client`; los tokens no salen de aquí.
import * as client from "openid-client";
import { z } from "zod";
import type { EnabledProvider } from "./providers.js";

export interface FlowChecks {
  state: string;
  nonce?: string;
  codeVerifier?: string;
}

export interface ExternalProvider {
  id: string;
  label: string;
  pkce: boolean;
  nonce: boolean;
  /** Para sanear el registro. */
  secrets: readonly string[];
  authorizationUrl(checks: FlowChecks, redirectUri: string): Promise<URL>;
  /** `callbackUrl` es `redirectUri` más la consulta recibida. `null`: sin correo verificado. */
  verifiedEmail(callbackUrl: URL, checks: FlowChecks): Promise<string | null>;
}

const emailSchema = z.email().max(254);

export function createOidcProvider(
  provider: EnabledProvider,
  options: { allowInsecureIssuer?: boolean } = {},
): ExternalProvider {
  const { id, label, issuer, discoveryUrl, scope, pkce, nonce, authParams } = provider;
  // Solo la pasan los tests: ni el entorno ni la configuración pueden activarla.
  const insecure = options.allowInsecureIssuer === true;
  const isHttps = (url: string) => new URL(url).protocol === "https:";
  if (!insecure && !(isHttps(issuer) && isHttps(discoveryUrl ?? issuer))) {
    throw new Error(`El proveedor ${id} exige https`);
  }

  let cached: client.Configuration | undefined;

  /** Descubrimiento en el primer uso; un fallo no se guarda. */
  async function configuration(): Promise<client.Configuration> {
    if (cached) return cached;
    const config = await client.discovery(
      new URL(discoveryUrl ?? issuer),
      provider.clientId,
      provider.clientSecret,
      undefined,
      {
        timeout: 10,
        execute: [
          client.enableNonRepudiationChecks,
          ...(insecure ? [client.allowInsecureRequests] : []),
        ],
      },
    );
    // Con una URL completa de descubrimiento la librería no compara el emisor.
    if (config.serverMetadata().issuer !== issuer) {
      throw new Error("El emisor declarado no es el configurado");
    }
    cached = config;
    return config;
  }

  return {
    id,
    label,
    pkce,
    nonce,
    secrets: [provider.clientSecret],

    async authorizationUrl(checks, redirectUri) {
      const config = await configuration();
      const parameters: Record<string, string> = {
        ...authParams,
        redirect_uri: redirectUri,
        scope,
        state: checks.state,
      };
      if (checks.nonce) parameters.nonce = checks.nonce;
      if (checks.codeVerifier) {
        parameters.code_challenge = await client.calculatePKCECodeChallenge(checks.codeVerifier);
        parameters.code_challenge_method = "S256";
      }
      return client.buildAuthorizationUrl(config, parameters);
    },

    async verifiedEmail(callbackUrl, checks) {
      const config = await configuration();
      const tokens = await client.authorizationCodeGrant(config, callbackUrl, {
        expectedState: checks.state,
        expectedNonce: checks.nonce,
        pkceCodeVerifier: checks.codeVerifier,
        idTokenExpected: true,
      });
      const claims = tokens.claims();
      if (!claims) return null;

      // Correo y verificación salen de la misma fuente.
      let source: Readonly<Record<string, unknown>> = claims;
      const inIdToken = "email" in claims && "email_verified" in claims;
      if (!inIdToken && config.serverMetadata().userinfo_endpoint) {
        source = await client.fetchUserInfo(config, tokens.access_token, claims.sub);
      }

      if (source.email_verified !== true && source.email_verified !== "true") return null;
      const email = emailSchema.safeParse(source.email);
      return email.success ? email.data.toLowerCase() : null;
    },
  };
}
