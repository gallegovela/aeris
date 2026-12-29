import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import pg from "pg";
import { assertSchemaName, DEFAULT_SCHEMA } from "./schema-name.js";

export function createPool(databaseUrl: string, schema: string = DEFAULT_SCHEMA): pg.Pool {
  return new pg.Pool({
    connectionString: databaseUrl,
    connectionTimeoutMillis: 2000,
    options: `-c search_path=${assertSchemaName(schema)}`,
  });
}

export function createDb(pool: pg.Pool): NodePgDatabase {
  return drizzle({ client: pool });
}
