import { describeError } from "../migrate.js";
import { assertSchemaName, DEFAULT_SCHEMA } from "../schema-name.js";

export function readDbEnv(env: NodeJS.ProcessEnv): { databaseUrl: string; schema: string } {
  if (!env.DATABASE_URL) throw new Error("Falta DATABASE_URL");
  return {
    databaseUrl: env.DATABASE_URL,
    schema: assertSchemaName(env.DB_SCHEMA ?? DEFAULT_SCHEMA),
  };
}

/** Ejecuta un comando: `OK: …` y 0, o el error sin URL ni credenciales y 1. */
export async function runCli(command: () => Promise<string>): Promise<void> {
  try {
    console.log(`OK: ${await command()}`);
  } catch (error) {
    const { code, message } = describeError(error);
    console.error(code === "Error" ? message : `${code}: ${message}`);
    process.exitCode = 1;
  }
}
