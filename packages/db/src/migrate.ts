import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import pg from "pg";
import { assertSchemaName, DEFAULT_SCHEMA } from "./schema-name.js";

const TABLE = "__drizzle_migrations";
const DEFAULT_FOLDER = fileURLToPath(new URL("../migrations", import.meta.url));

/** Drizzle omite en silencio una migración más antigua que la última aplicada. */
export class MigrationSkipped extends Error {
  constructor() {
    super("MigrationSkipped");
    this.name = "MigrationSkipped";
  }
}

/**
 * Código y mensaje de un error para los logs: nunca `detail`, URL ni credenciales.
 * Drizzle envuelve el error de PostgreSQL (con la consulta) en `cause`.
 */
export function describeError(error: unknown): { code: string; message: string } {
  const source = error instanceof Error && error.cause instanceof Error ? error.cause : error;
  if (!(source instanceof Error)) return { code: "Error", message: "error desconocido" };
  const code = "code" in source && typeof source.code === "string" ? source.code : source.name;
  return { code, message: source.message };
}

async function assertAllApplied(client: pg.Client, schema: string, folder: string): Promise<void> {
  const journal = JSON.parse(readFileSync(join(folder, "meta/_journal.json"), "utf8")) as {
    entries: { when: number }[];
  };
  const result = await client.query<{ created_at: string }>(
    `select created_at from "${schema}"."${TABLE}"`,
  );
  const applied = new Set(result.rows.map((row) => Number(row.created_at)));

  if (journal.entries.some((entry) => !applied.has(entry.when))) throw new MigrationSkipped();
  if (applied.size > journal.entries.length) {
    console.warn("La base de datos tiene migraciones que esta versión no conoce");
  }
}

export async function runMigrations(
  databaseUrl: string,
  schema: string = DEFAULT_SCHEMA,
  folder: string = DEFAULT_FOLDER,
): Promise<void> {
  assertSchemaName(schema);
  const client = new pg.Client({
    connectionString: databaseUrl,
    connectionTimeoutMillis: 10000,
    options: `-c search_path=${schema}`,
  });
  // Sin manejador, un corte de conexión detendría el proceso; la consulta ya falla.
  client.on("error", () => {});
  await client.connect();
  try {
    // Un solo proceso migra cada esquema; el bloqueo se libera al cerrar.
    await client.query("select pg_advisory_lock(hashtextextended($1, 0))", [
      `aeris:migrate:${schema}`,
    ]);
    await migrate(drizzle({ client }), {
      migrationsFolder: folder,
      migrationsSchema: schema,
      migrationsTable: TABLE,
    });
    await assertAllApplied(client, schema, folder);
  } finally {
    await client.end();
  }
}
