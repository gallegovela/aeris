// Variables de copia y restauración (design.md §Copias y restauración). Son opcionales
// para la aplicación: solo las leen las órdenes de copia.
import { assertSchemaName, DEFAULT_SCHEMA } from "@aeris/db";
import { z } from "zod";
import { BackupError } from "./tools.js";

export interface SourceConfig {
  databaseUrl: string;
  dbSchema: string;
  s3: {
    endpoint: string;
    region: string;
    bucket: string;
    accessKeyId: string;
    secretAccessKey: string;
  };
}

export interface BackupConfig extends SourceConfig {
  dest: string;
  /** Clave pública `age1…`. */
  ageRecipient: string;
  /** Solo pruebas; no sale del entorno. */
  filesPrefix?: string;
}

export interface RestoreConfig {
  dest: string;
  /** Fichero con la clave privada. */
  identityFile: string;
  databaseUrl: string;
  s3: SourceConfig["s3"];
}

const anyValue = z.string();

/** En producción el remoto se llama siempre `backup`; un directorio se perdería. */
function destSchema(production: boolean) {
  return z
    .string()
    .refine((value) => /^backup:.+/.test(value) || (!production && value.startsWith("/")));
}

const recipientSchema = z.string().regex(/^age1[0-9a-z]+$/);
const databaseUrlSchema = z.string().refine((value) => URL.canParse(value));
const schemaNameSchema = z.string().refine((value) => {
  try {
    assertSchemaName(value);
    return true;
  } catch {
    return false;
  }
});

/** Lanza por la primera variable ausente, vacía o no válida. */
function read(env: NodeJS.ProcessEnv, key: string, schema: z.ZodType<string> = anyValue): string {
  const value = env[key];
  if (!value) throw new BackupError(`Falta ${key}`);
  const parsed = schema.safeParse(value);
  if (!parsed.success) throw new BackupError(`Valor no válido en ${key}`);
  return parsed.data;
}

function readDest(env: NodeJS.ProcessEnv): string {
  return read(env, "BACKUP_DEST", destSchema(env.NODE_ENV === "production"));
}

function readS3(env: NodeJS.ProcessEnv, bucketKey: string): SourceConfig["s3"] {
  // El bucket de restauración se pide antes que el resto de claves S3.
  const bucket = bucketKey === "S3_BUCKET" ? undefined : read(env, bucketKey);
  return {
    endpoint: read(env, "S3_ENDPOINT"),
    region: read(env, "S3_REGION"),
    bucket: bucket ?? read(env, bucketKey),
    accessKeyId: read(env, "S3_ACCESS_KEY_ID"),
    secretAccessKey: read(env, "S3_SECRET_ACCESS_KEY"),
  };
}

export function loadBackupConfig(env: NodeJS.ProcessEnv): BackupConfig {
  return {
    dest: readDest(env),
    ageRecipient: read(env, "BACKUP_AGE_RECIPIENT", recipientSchema),
    databaseUrl: read(env, "DATABASE_URL", databaseUrlSchema),
    s3: readS3(env, "S3_BUCKET"),
    dbSchema: env.DB_SCHEMA ? read(env, "DB_SCHEMA", schemaNameSchema) : DEFAULT_SCHEMA,
  };
}

export function loadRestoreConfig(env: NodeJS.ProcessEnv): RestoreConfig {
  return {
    dest: readDest(env),
    identityFile: read(env, "BACKUP_AGE_IDENTITY_FILE"),
    databaseUrl: read(env, "RESTORE_DATABASE_URL", databaseUrlSchema),
    s3: readS3(env, "RESTORE_S3_BUCKET"),
  };
}
