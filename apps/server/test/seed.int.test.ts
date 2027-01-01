import { createDb, createPool, runMigrations, uuidv7 } from "@aeris/db";
import { afterEach, describe, expect, it, vi } from "vitest";
import { QUESTIONS } from "../../../packages/db/src/testing/fixtures.js";
import { seedTest } from "../../../packages/db/src/testing/seed-test.js";
import { withTempSchema } from "../../../packages/db/src/testing/temp-schema.js";

const databaseUrl = process.env.DATABASE_URL ?? "";

type Pool = ReturnType<typeof createPool>;

const TABLES = [
  "hospital",
  "account",
  "membership",
  "itinerary",
  "course",
  "enrollment",
  "platform_role_assignment",
  "module",
  "module_course",
  "module_link",
  "question",
  "question_version",
  "clinical_case",
  "clinical_case_version",
  "invitation",
  "invitation_course",
];

async function counts(pool: Pool) {
  const entries: [string, number][] = [];
  for (const table of TABLES) {
    const result = await pool.query<{ total: number }>(
      `select count(*)::int as total from ${table}`,
    );
    entries.push([table, result.rows[0]?.total ?? -1]);
  }
  return Object.fromEntries(entries);
}

async function rows(pool: Pool, query: string) {
  return (await pool.query<Record<string, unknown>>(query)).rows;
}

afterEach(() => vi.unstubAllEnvs());

// Cubre: CA-PLAT-20
describe("seed de pruebas", () => {
  it("carga los datos del diseño y no duplica ni sobrescribe al repetirse", async () => {
    await withTempSchema(async (schema) => {
      await runMigrations(databaseUrl, schema);
      const pool = createPool(databaseUrl, schema);
      try {
        const db = createDb(pool);
        await seedTest(db);
        const first = await counts(pool);

        // Cambios hechos después del seed: otra versión de una pregunta y un nombre.
        const question = QUESTIONS[0];
        if (!question) throw new Error("sin preguntas");
        const edited = uuidv7();
        await pool.query(
          `insert into question_version (id, hospital_id, question_id, version, stem, options, correct, explanation)
           select $1, hospital_id, question_id, 2, 'Editada', options, correct, explanation
           from question_version where id = $2`,
          [edited, question.versionId],
        );
        await pool.query("update question set current_version_id = $1 where id = $2", [
          edited,
          question.id,
        ]);
        await pool.query("update hospital set name = 'Nombre editado' where slug = 'prueba'");

        await seedTest(db);

        expect(await counts(pool)).toEqual({ ...first, question_version: 13 });
        expect(
          await rows(
            pool,
            `select current_version_id from question where id = '${question.id}'`,
          ),
        ).toEqual([{ current_version_id: edited }]);
        expect(await rows(pool, "select slug, name from hospital order by slug")).toEqual([
          { slug: "prueba", name: "Nombre editado" },
          { slug: "valme", name: "Hospital Universitario de Valme" },
        ]);

        expect(first).toMatchObject({
          hospital: 2,
          module: 7,
          question: 12,
          module_link: 4,
          clinical_case: 2,
          platform_role_assignment: 1,
          invitation: 3,
          invitation_course: 3,
        });
        expect(
          await rows(
            pool,
            `select h.slug, a.email, m.is_admin, e.role, c.name as course, m.alias from membership m
             join hospital h on h.id = m.hospital_id join account a on a.id = m.account_id
             left join enrollment e on e.membership_id = m.id
             left join course c on c.id = e.course_id
             where m.status = 'active' order by h.slug, a.email, c.position`,
          ),
        ).toEqual(
          (
            [
              ["prueba", "admin@prueba.example", true, null, null, "admin"],
              ["prueba", "multi@aeris.example", false, "resident", "R1", "Multi Prueba"],
              ["valme", "admin1@valme.example", true, null, null, "admin1"],
              ["valme", "admin2@valme.example", true, null, null, "admin2"],
              ["valme", "multi@aeris.example", false, "resident", "R1", "Multi Valme"],
              ...[1, 2, 3, 4, 5].map((n) => [
                "valme",
                `residente${n}@valme.example`,
                false,
                "resident",
                `R${n}`,
                `Residente ${n}`,
              ]),
              ["valme", "tutor@valme.example", false, "tutor", "R1", "tutor"],
              ["valme", "tutor@valme.example", false, "tutor", "R2", "tutor"],
            ] as const
          ).map(([slug, email, is_admin, role, course, alias]) => ({
            slug,
            email,
            is_admin,
            role,
            course,
            alias,
          })),
        );
        expect(
          await rows(
            pool,
            `select a.email from platform_role_assignment p join account a on a.id = p.account_id
             where not exists (select 1 from membership m where m.account_id = a.id)`,
          ),
        ).toEqual([{ email: "plataforma@aeris.example" }]);
        expect(await rows(pool, "select name from module where published")).toEqual([
          { name: "Urgencias básico" },
        ]);
        expect(
          await rows(pool, "select count(*)::int as total from question group by topic"),
        ).toEqual([{ total: 3 }, { total: 3 }, { total: 3 }, { total: 3 }]);
        expect(
          await rows(
            pool,
            `select count(*)::int as total from clinical_case c
             join clinical_case_version v on v.id = c.current_version_id where v.published`,
          ),
        ).toEqual([{ total: 2 }]);
      } finally {
        await pool.end();
      }
    });
  });

  it("se niega en producción", async () => {
    vi.stubEnv("NODE_ENV", "production");
    const pool = createPool(databaseUrl);
    try {
      await expect(seedTest(createDb(pool))).rejects.toThrow("no se ejecuta en producción");
    } finally {
      await pool.end();
    }
  });
});
