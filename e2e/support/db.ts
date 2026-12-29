// Datos que los e2e insertan en el esquema del stack de pruebas.
import { randomBytes, randomUUID } from "node:crypto";
import pg from "pg";

export const uniqueEmail = (name: string) =>
  `${name}-${randomBytes(4).toString("hex")}@fixture.example`;

/** Invitación activa en Valme (requiere `db:seed:test`). */
export async function inviteToValme(email: string): Promise<void> {
  const schema = process.env.DB_SCHEMA ?? "public";
  const client = new pg.Client({
    connectionString: process.env.DATABASE_URL,
    options: `-c search_path=${schema}`,
  });
  await client.connect();
  try {
    const result = await client.query(
      `insert into invitation (id, hospital_id, email, role)
       select $1, id, $2, 'resident' from hospital where slug = 'valme'`,
      [randomUUID(), email],
    );
    if (result.rowCount !== 1) throw new Error("Falta el hospital Valme: ejecuta db:seed:test");
  } finally {
    await client.end();
  }
}
