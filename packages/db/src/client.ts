import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import pg from "pg";

export function createPool(databaseUrl: string): pg.Pool {
  return new pg.Pool({ connectionString: databaseUrl, connectionTimeoutMillis: 2000 });
}

export function createDb(pool: pg.Pool): NodePgDatabase {
  return drizzle({ client: pool });
}
