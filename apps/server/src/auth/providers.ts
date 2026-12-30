// Catálogo de proveedores de acceso externo. Añadir uno OpenID Connect es una
// entrada aquí y sus dos variables de entorno.

export interface ProviderDefinition {
  /** `/^[a-z][a-z0-9-]*$/`; forma la URL y el nombre de las variables. */
  id: string;
  /** Texto del botón: «Continuar con <label>». */
  label: string;
  /** Emisor que declaran los metadatos y el ID token, `https`. */
  issuer: string;
  /** Documento de descubrimiento, `https`; solo si no cuelga del emisor. */
  discoveryUrl?: string;
  scope: string;
  pkce: boolean;
  nonce: boolean;
  authParams?: Readonly<Record<string, string>>;
}

export interface ProviderCredentials {
  clientId: string;
  clientSecret: string;
}

export type EnabledProvider = ProviderDefinition & ProviderCredentials;

export const PROVIDERS: readonly ProviderDefinition[] = [
  {
    id: "google",
    label: "Google",
    issuer: "https://accounts.google.com",
    scope: "openid email",
    pkce: true,
    nonce: true,
    // Permite elegir cuenta: equipos compartidos o correo invitado distinto.
    authParams: { prompt: "select_account" },
  },
  {
    id: "linkedin",
    label: "LinkedIn",
    // Su documento está bajo `/oauth`, pero declara como emisor el dominio.
    issuer: "https://www.linkedin.com",
    discoveryUrl: "https://www.linkedin.com/oauth/.well-known/openid-configuration",
    scope: "openid email",
    pkce: false,
    nonce: false,
  },
];

export function providerEnvKeys(id: string): { clientId: string; clientSecret: string } {
  const prefix = `OIDC_${id.toUpperCase().replaceAll("-", "_")}`;
  return { clientId: `${prefix}_CLIENT_ID`, clientSecret: `${prefix}_CLIENT_SECRET` };
}

/** Activos los que tienen las dos credenciales; `incomplete`, los que solo tienen una. */
export function enabledProviders(
  env: NodeJS.ProcessEnv,
  catalog: readonly ProviderDefinition[] = PROVIDERS,
): { providers: EnabledProvider[]; incomplete: { provider: string; missing: string }[] } {
  const providers: EnabledProvider[] = [];
  const incomplete: { provider: string; missing: string }[] = [];
  for (const definition of catalog) {
    const keys = providerEnvKeys(definition.id);
    const clientId = env[keys.clientId]?.trim();
    const clientSecret = env[keys.clientSecret]?.trim();
    if (clientId && clientSecret) {
      providers.push({ ...definition, clientId, clientSecret });
    } else if (clientId || clientSecret) {
      const missing = clientId ? keys.clientSecret : keys.clientId;
      incomplete.push({ provider: definition.id, missing });
    }
  }
  return { providers, incomplete };
}
