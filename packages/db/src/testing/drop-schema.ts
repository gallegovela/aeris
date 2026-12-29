// Única excepción a RF-PLAT-20: borrar un esquema `t_…` creado por la ejecución.
import { fileURLToPath } from "node:url";
import pg from "pg";
import { readDbEnv, runCli } from "../cli/env.js";
import { TEST_SCHEMA } from "../schema-name.js";

export async function dropTestSchema(databaseUrl: string, schema: string): Promise<void> {
  if (!TEST_SCHEMA.test(schema)) throw new Error("Solo se borran esquemas de pruebas (t_…)");
  const client = new pg.Client({ connectionString: databaseUrl, connectionTimeoutMillis: 10000 });
  await client.connect();
  try {
    await client.query(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`);
  } finally {
    await client.end();
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  await runCli(async () => {
    const { databaseUrl, schema } = readDbEnv(process.env);
    await dropTestSchema(databaseUrl, schema);
    return `esquema ${schema} borrado`;
  });
}
