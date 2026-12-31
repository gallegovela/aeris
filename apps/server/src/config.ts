import { assertSchemaName, DEFAULT_SCHEMA } from "@aeris/db";
import { z } from "zod";
import { enabledProviders } from "./auth/providers.js";

export interface Config {
  databaseUrl: string;
  s3Endpoint: string;
  s3Region: string;
  s3Bucket: string;
  s3AccessKeyId: string;
  s3SecretAccessKey: string;
  appUrl: string;
  smtpUrl: string;
  mailFrom: string;
  port: number;
  dbSchema: string;
  /** Proveedores de acceso externos; sus variables son opcionales. */
  oidc: ReturnType<typeof enabledProviders>;
  /** Clave de los justificantes; opcional: sin ella la aplicación arranca. */
  fileEncKey: Buffer | null;
  fileEncKeyStatus: "ok" | "missing" | "invalid";
}

/** Base64 de 32 bytes (`openssl rand -base64 32`). */
const FILE_ENC_KEY_PATTERN = /^[A-Za-z0-9+/]{43}=$/;

function fileEncKey(value: string | undefined): Pick<Config, "fileEncKey" | "fileEncKeyStatus"> {
  if (!value) return { fileEncKey: null, fileEncKeyStatus: "missing" };
  if (!FILE_ENC_KEY_PATTERN.test(value)) return { fileEncKey: null, fileEncKeyStatus: "invalid" };
  return { fileEncKey: Buffer.from(value, "base64"), fileEncKeyStatus: "ok" };
}

const required = z.string().min(1);

const schemaName = z.string().refine((name) => {
  try {
    assertSchemaName(name);
    return true;
  } catch {
    return false;
  }
});

const envSchema = z.object({
  DATABASE_URL: required,
  S3_ENDPOINT: required,
  S3_REGION: required,
  S3_BUCKET: required,
  S3_ACCESS_KEY_ID: required,
  S3_SECRET_ACCESS_KEY: required,
  // De ella dependen el enlace de acceso, el control de origen y `Secure`.
  APP_URL: z.url({ protocol: /^https?$/ }),
  SMTP_URL: required,
  MAIL_FROM: required,
  PORT: z.coerce.number().int().positive().default(3000),
  DB_SCHEMA: schemaName.default(DEFAULT_SCHEMA),
});

/** Claves sin valor por defecto: deben estar en las dos plantillas de `.env`. */
export const REQUIRED_ENV_KEYS = [
  "DATABASE_URL",
  "S3_ENDPOINT",
  "S3_REGION",
  "S3_BUCKET",
  "S3_ACCESS_KEY_ID",
  "S3_SECRET_ACCESS_KEY",
  "APP_URL",
  "SMTP_URL",
  "MAIL_FROM",
] as const;

export function loadConfig(env: NodeJS.ProcessEnv): Config {
  const parsed = envSchema.safeParse(env);
  if (!parsed.success) {
    // Solo nombres de variables: los valores pueden ser secretos.
    const keys = parsed.error.issues.map((issue) => issue.path.join("."));
    throw new Error(`Configuración no válida: ${keys.join(", ")}`);
  }
  const data = parsed.data;
  return {
    databaseUrl: data.DATABASE_URL,
    s3Endpoint: data.S3_ENDPOINT,
    s3Region: data.S3_REGION,
    s3Bucket: data.S3_BUCKET,
    s3AccessKeyId: data.S3_ACCESS_KEY_ID,
    s3SecretAccessKey: data.S3_SECRET_ACCESS_KEY,
    appUrl: data.APP_URL,
    smtpUrl: data.SMTP_URL,
    mailFrom: data.MAIL_FROM,
    port: data.PORT,
    dbSchema: data.DB_SCHEMA,
    oidc: enabledProviders(env),
    ...fileEncKey(env.FILE_ENC_KEY),
  };
}
