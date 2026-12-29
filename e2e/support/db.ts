// Datos que los e2e insertan en el esquema del stack de pruebas.
import { randomBytes, randomUUID } from "node:crypto";
import pg from "pg";

export const uniqueEmail = (name: string) =>
  `${name}-${randomBytes(4).toString("hex")}@fixture.example`;

/** Invitación activa de residente en Valme (requiere `db:seed:test`). */
export async function inviteToValme(email: string, course = "R2"): Promise<void> {
  const schema = process.env.DB_SCHEMA ?? "public";
  const client = new pg.Client({
    connectionString: process.env.DATABASE_URL,
    options: `-c search_path=${schema}`,
  });
  await client.connect();
  try {
    const id = randomUUID();
    const result = await client.query(
      `with invited as (
         insert into invitation (id, hospital_id, email)
         select $1, id, $2 from hospital where slug = 'valme'
         returning id, hospital_id
       )
       insert into invitation_course (hospital_id, invitation_id, itinerary_id, course_id, role)
       select c.hospital_id, invited.id, c.itinerary_id, c.id, 'resident'
       from invited
       join course c on c.hospital_id = invited.hospital_id and c.name = $3
       join itinerary i on i.id = c.itinerary_id and i.name = 'Cirugía General y Digestiva'`,
      [id, email, course],
    );
    if (result.rowCount !== 1) throw new Error("Falta el hospital Valme: ejecuta db:seed:test");
  } finally {
    await client.end();
  }
}
