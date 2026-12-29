import type pg from "pg";
import { describe, expect, it } from "vitest";
import { createDb, createPool } from "./client.js";
import { findCourses } from "./courses.js";
import { insertHospitalWithAdmins } from "./hospitals.js";
import { uuidv7 } from "./id.js";
import { runMigrations } from "./migrate.js";
import { withTempSchema } from "./testing/temp-schema.js";

const databaseUrl = process.env.DATABASE_URL ?? "";

async function withMigrated(fn: (pool: pg.Pool, schema: string) => Promise<void>) {
  await withTempSchema(async (schema) => {
    await runMigrations(databaseUrl, schema);
    const pool = createPool(databaseUrl, schema);
    try {
      await fn(pool, schema);
    } finally {
      await pool.end();
    }
  });
}

/** Hospital ficticio con módulo, pregunta y versión. */
async function seedHospital(pool: pg.Pool, slug: string) {
  const { hospitalId, membershipIds } = await createDb(pool).transaction((tx) =>
    insertHospitalWithAdmins(tx, {
      name: `Hospital ${slug}`,
      slug,
      adminEmails: [`admin@${slug}.example`],
    }),
  );
  const moduleId = uuidv7();
  const questionId = uuidv7();
  const versionId = uuidv7();
  // El itinerario y sus cursos los crea el alta del hospital.
  const [course] = await findCourses(createDb(pool), hospitalId);
  if (!course) throw new Error("El hospital no tiene cursos");
  const { itineraryId, id: courseId } = course;
  await pool.query(
    "insert into module (id, hospital_id, itinerary_id, name, cover) values ($1, $2, $3, 'M', 1)",
    [moduleId, hospitalId, itineraryId],
  );
  await pool.query(
    "insert into question (id, hospital_id, module_id, position, topic) values ($1, $2, $3, 1, 'T')",
    [questionId, hospitalId, moduleId],
  );
  await pool.query(
    `insert into question_version (id, hospital_id, question_id, version, stem, options, correct, explanation)
     values ($1, $2, $3, 1, 'E', '["a","b"]', 'A', 'C')`,
    [versionId, hospitalId, questionId],
  );
  return {
    hospitalId,
    membershipId: membershipIds[0] ?? "",
    itineraryId,
    courseId,
    moduleId,
    questionId,
    versionId,
  };
}

// Cubre: CA-PLAT-18
describe("aislamiento entre hospitales", () => {
  it("toda tabla de negocio tiene hospital_id y sus claves foráneas lo incluyen", async () => {
    await withMigrated(async (pool, schema) => {
      const without = await pool.query<{ table_name: string }>(
        `select t.table_name from information_schema.tables t
         where t.table_schema = $1 and not exists (
           select 1 from information_schema.columns c
           where c.table_schema = t.table_schema and c.table_name = t.table_name
             and c.column_name = 'hospital_id' and c.is_nullable = 'NO')`,
        [schema],
      );
      const excluded = without.rows.map((row) => row.table_name).sort();
      expect(excluded).toEqual(
        [
          "__drizzle_migrations",
          "account",
          "audit_event",
          "hospital",
          "magic_link",
          "platform_role_assignment",
          "rate_limit",
          "session",
        ].sort(),
      );

      const keys = await pool.query<{ source: string; target: string; columns: string[] }>(
        `select s.relname as source, t.relname as target,
                array_agg(a.attname::text) as columns
         from pg_constraint c
         join pg_class s on s.oid = c.conrelid
         join pg_class t on t.oid = c.confrelid
         join pg_namespace n on n.oid = s.relnamespace
         join pg_attribute a on a.attrelid = c.conrelid and a.attnum = any(c.conkey)
         where c.contype = 'f' and n.nspname = $1
         group by c.oid, s.relname, t.relname`,
        [schema],
      );
      const business = keys.rows.filter(
        (key) => !excluded.includes(key.source) && !excluded.includes(key.target),
      );
      expect(business.length).toBeGreaterThan(20);
      expect(business.filter((key) => !key.columns.includes("hospital_id"))).toEqual([]);
    });
  });

  it("la base de datos rechaza enlazar filas de hospitales distintos", async () => {
    await withMigrated(async (pool) => {
      const a = await seedHospital(pool, "uno");
      const b = await seedHospital(pool, "dos");
      const rejected = { code: "23503" };

      await expect(
        pool.query(
          "insert into module_resident (hospital_id, module_id, membership_id) values ($1, $2, $3)",
          [a.hospitalId, a.moduleId, b.membershipId],
        ),
      ).rejects.toMatchObject(rejected);

      await expect(
        pool.query(
          `insert into question_version (id, hospital_id, question_id, version, stem, options, correct, explanation)
           values ($1, $2, $3, 2, 'E', '["a","b"]', 'A', 'C')`,
          [uuidv7(), b.hospitalId, a.questionId],
        ),
      ).rejects.toMatchObject(rejected);

      const confirm = (membershipId: string, versionId: string, id = uuidv7()) =>
        pool.query(
          `insert into question_confirmation
             (id, hospital_id, membership_id, question_id, version_id, confirmed_at, confirmed_year)
           values ($1, $2, $3, $4, $5, now(), 2026)`,
          [id, a.hospitalId, membershipId, a.questionId, versionId],
        );
      await expect(confirm(b.membershipId, a.versionId)).rejects.toMatchObject(rejected);
      await expect(confirm(a.membershipId, b.versionId)).rejects.toMatchObject(rejected);
      const confirmationId = uuidv7();
      await confirm(a.membershipId, a.versionId, confirmationId);

      const attemptId = uuidv7();
      await pool.query(
        "insert into attempt (id, hospital_id, membership_id, module_id, config) values ($1, $2, $3, $4, '{}')",
        [attemptId, a.hospitalId, a.membershipId, a.moduleId],
      );
      await expect(
        pool.query(
          `insert into attempt_item
             (id, hospital_id, membership_id, attempt_id, position, question_id, version_id, option_order)
           values ($1, $2, $3, $4, 1, $5, $6, '[0,1]')`,
          [uuidv7(), a.hospitalId, a.membershipId, attemptId, b.questionId, b.versionId],
        ),
      ).rejects.toMatchObject(rejected);

      await expect(
        pool.query(
          `insert into question_answer (confirmation_id, hospital_id, membership_id, selected, is_correct)
           values ($1, $2, $3, 'A', true)`,
          [confirmationId, b.hospitalId, b.membershipId],
        ),
      ).rejects.toMatchObject(rejected);
    });
  });

  // Cubre: RF-CUR-01, RF-CUR-08
  it("cursos: ni de otro hospital ni, en un módulo, de otro itinerario", async () => {
    await withMigrated(async (pool) => {
      const a = await seedHospital(pool, "uno");
      const b = await seedHospital(pool, "dos");
      const rejected = { code: "23503" };

      await expect(
        pool.query(
          `insert into enrollment (id, hospital_id, membership_id, itinerary_id, course_id, role)
           values ($1, $2, $3, $4, $5, 'tutor')`,
          [uuidv7(), a.hospitalId, a.membershipId, b.itineraryId, b.courseId],
        ),
      ).rejects.toMatchObject(rejected);

      const invitationId = uuidv7();
      await pool.query(
        "insert into invitation (id, hospital_id, email) values ($1, $2, 'x@fixture.example')",
        [invitationId, a.hospitalId],
      );
      await expect(
        pool.query(
          `insert into invitation_course (hospital_id, invitation_id, itinerary_id, course_id, role)
           values ($1, $2, $3, $4, 'resident')`,
          [a.hospitalId, invitationId, b.itineraryId, b.courseId],
        ),
      ).rejects.toMatchObject(rejected);

      const second = uuidv7();
      const secondCourse = uuidv7();
      await pool.query("insert into itinerary (id, hospital_id, name) values ($1, $2, 'Otro')", [
        second,
        a.hospitalId,
      ]);
      await pool.query(
        `insert into course (id, hospital_id, itinerary_id, position, name)
         values ($1, $2, $3, 1, 'R1')`,
        [secondCourse, a.hospitalId, second],
      );
      for (const itineraryId of [a.itineraryId, second]) {
        await expect(
          pool.query(
            `insert into module_course (hospital_id, itinerary_id, module_id, course_id)
             values ($1, $2, $3, $4)`,
            [a.hospitalId, itineraryId, a.moduleId, secondCourse],
          ),
        ).rejects.toMatchObject(rejected);
      }
    });
  });
});
