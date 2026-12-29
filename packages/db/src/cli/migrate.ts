import { runMigrations } from "../migrate.js";
import { readDbEnv, runCli } from "./env.js";

await runCli(async () => {
  const { databaseUrl, schema } = readDbEnv(process.env);
  await runMigrations(databaseUrl, schema);
  return "migraciones aplicadas";
});
