import { createDb, createPool } from "../client.js";
import { seedProduction } from "../seed/production.js";
import { readDbEnv, runCli } from "./env.js";

await runCli(async () => {
  const { databaseUrl, schema } = readDbEnv(process.env);
  const pool = createPool(databaseUrl, schema);
  try {
    const result = await seedProduction(createDb(pool), process.env);
    return `hospital ${result.hospital}, plataforma ${result.platformAdmin}`;
  } finally {
    await pool.end();
  }
});
