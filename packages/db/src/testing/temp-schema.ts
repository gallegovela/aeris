import { randomBytes } from "node:crypto";
import { dropTestSchema } from "./drop-schema.js";

export function newTestSchemaName(now: Date = new Date()): string {
  const stamp = now.toISOString().replace(/\D/g, "").slice(0, 14);
  return `t_${stamp}_${randomBytes(3).toString("hex")}`;
}

/** Ejecuta `fn` con un nombre de esquema propio y lo borra al terminar. */
export async function withTempSchema<T>(fn: (schema: string) => Promise<T>): Promise<T> {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) throw new Error("Falta DATABASE_URL");

  const schema = newTestSchemaName();
  try {
    return await fn(schema);
  } finally {
    await dropTestSchema(databaseUrl, schema);
  }
}
