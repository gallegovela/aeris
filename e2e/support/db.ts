// Datos que los e2e insertan en el esquema del stack de pruebas.
import { randomBytes, randomUUID } from "node:crypto";
import pg from "pg";

export const uniqueEmail = (name: string) =>
  `${name}-${randomBytes(4).toString("hex")}@fixture.example`;

const ITINERARY = "Cirugía General y Digestiva";

async function withDb<T>(fn: (client: pg.Client) => Promise<T>): Promise<T> {
  const schema = process.env.DB_SCHEMA ?? "public";
  const client = new pg.Client({
    connectionString: process.env.DATABASE_URL,
    options: `-c search_path=${schema}`,
  });
  await client.connect();
  try {
    return await fn(client);
  } finally {
    await client.end();
  }
}

/** Devuelve el id de la cuenta, que crea si falta. */
async function ensureAccount(client: pg.Client, email: string): Promise<string> {
  const found = await client.query<{ id: string }>(
    "select id from account where lower(email) = lower($1)",
    [email],
  );
  if (found.rows[0]) return found.rows[0].id;
  const id = randomUUID();
  await client.query("insert into account (id, email) values ($1, $2)", [id, email]);
  return id;
}

/** Cuenta con nombres y rol de plataforma. */
export async function addPlatformAdmin(email: string): Promise<void> {
  await withDb(async (client) => {
    const accountId = await ensureAccount(client, email);
    await client.query(
      "update account set first_name = 'Nombre', last_name = 'Ficticio' where id = $1",
      [accountId],
    );
    await client.query(
      "insert into platform_role_assignment (account_id, role) values ($1, 'platform_admin')",
      [accountId],
    );
  });
}

/** Invitación activa de residente en Valme (requiere `db:seed:test`). */
export async function inviteToValme(email: string, course = "R2", alias?: string): Promise<void> {
  await withDb(async (client) => {
    await ensureAccount(client, email);
    const result = await client.query(
      `with invited as (
         insert into invitation (id, hospital_id, email, alias)
         select $1, id, $2, $5 from hospital where slug = 'valme'
         returning id, hospital_id
       )
       insert into invitation_course (hospital_id, invitation_id, itinerary_id, course_id, role)
       select c.hospital_id, invited.id, c.itinerary_id, c.id, 'resident'
       from invited
       join course c on c.hospital_id = invited.hospital_id and c.name = $3
       join itinerary i on i.id = c.itinerary_id and i.name = $4`,
      [randomUUID(), email, course, ITINERARY, alias ?? null],
    );
    if (result.rowCount !== 1) throw new Error("Falta el hospital Valme: ejecuta db:seed:test");
  });
}

type MemberOptions = {
  admin?: boolean;
  tutor?: string[];
  /** Nombre del curso en el que es residente. */
  resident?: string;
  names?: boolean;
};

/** Miembro activo de un hospital; `names: false` deja la cuenta sin nombre ni apellidos. */
export async function addMember(
  email: string,
  hospital: "valme" | "prueba",
  options: MemberOptions = {},
): Promise<void> {
  const { admin = false, tutor = [], resident, names = true } = options;
  const enrollments = [
    ...tutor.map((course) => ({ course, role: "tutor" })),
    ...(resident ? [{ course: resident, role: "resident" }] : []),
  ];
  await withDb(async (client) => {
    const accountId = await ensureAccount(client, email);
    if (names) {
      await client.query(
        "update account set first_name = 'Nombre', last_name = 'Ficticio' where id = $1",
        [accountId],
      );
    }
    const id = randomUUID();
    // Lo aleatorio va delante: el recorte a 30 no puede dejar dos alias iguales.
    const alias = `${randomBytes(4).toString("hex")}-${email}`.slice(0, 30);
    const result = await client.query(
      `insert into membership (id, hospital_id, account_id, alias, is_admin, status)
       select $1, id, $2, $3, $4, 'active' from hospital where slug = $5`,
      [id, accountId, alias, admin, hospital],
    );
    if (result.rowCount !== 1) {
      throw new Error(`Falta el hospital ${hospital}: ejecuta db:seed:test`);
    }
    for (const { course, role } of enrollments) {
      const inserted = await client.query(
        `insert into enrollment (id, hospital_id, membership_id, itinerary_id, course_id, role)
         select $1, c.hospital_id, m.id, c.itinerary_id, c.id, $5
         from membership m
         join course c on c.hospital_id = m.hospital_id and c.name = $3
         join itinerary i on i.id = c.itinerary_id and i.name = $4
         where m.id = $2`,
        [randomUUID(), id, course, ITINERARY, role],
      );
      if (inserted.rowCount !== 1) throw new Error(`Falta el curso ${course} en ${hospital}`);
    }
  });
}

export const addValmeMember = (email: string, options: MemberOptions = {}): Promise<void> =>
  addMember(email, "valme", options);
