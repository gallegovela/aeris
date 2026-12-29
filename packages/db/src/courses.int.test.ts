import type { EnrollmentRole } from "@aeris/shared";
import type pg from "pg";
import { describe, expect, it } from "vitest";
import { createDb, createPool } from "./client.js";
import { addEnrollment, findCourses, findEnrollments } from "./courses.js";
import { ensureAccount, insertHospitalWithAdmins } from "./hospitals.js";
import { uuidv7 } from "./id.js";
import { runMigrations } from "./migrate.js";
import { membership } from "./schema/core.js";
import { seedProduction } from "./seed/production.js";
import { withTempSchema } from "./testing/temp-schema.js";

const databaseUrl = process.env.DATABASE_URL ?? "";
const TODAY = "2026-06-15";

async function withMigrated(fn: (pool: pg.Pool) => Promise<void>) {
  await withTempSchema(async (schema) => {
    await runMigrations(databaseUrl, schema);
    const pool = createPool(databaseUrl, schema);
    try {
      await fn(pool);
    } finally {
      await pool.end();
    }
  });
}

const createHospital = (pool: pg.Pool, slug: string) =>
  createDb(pool).transaction((tx) =>
    insertHospitalWithAdmins(tx, {
      name: `Hospital ${slug}`,
      slug,
      adminEmails: [`admin@${slug}.example`],
    }),
  );

const itineraries = async (pool: pg.Pool) =>
  (
    await pool.query<{ slug: string; itinerary: string; courses: string[] }>(
      `select h.slug, i.name as itinerary,
              array_agg(c.position || ':' || c.name order by c.position) as courses
       from hospital h join itinerary i on i.hospital_id = h.id
       join course c on c.itinerary_id = i.id
       group by h.slug, i.id, i.name order by h.slug`,
    )
  ).rows;

const expected = (slug: string) => ({
  slug,
  itinerary: "Cirugía General y Digestiva",
  courses: ["1:R1", "2:R2", "3:R3", "4:R4", "5:R5"],
});

// Cubre: CA-CUR-01
describe("itinerario del hospital", () => {
  it("un hospital nace con el itinerario R1–R5", async () => {
    await withMigrated(async (pool) => {
      await createHospital(pool, "uno");
      await createHospital(pool, "dos");

      expect(await itineraries(pool)).toEqual([expected("dos"), expected("uno")]);
    });
  });

  it("el itinerario no se duplica al repetir el seed de producción", async () => {
    await withMigrated(async (pool) => {
      const env = {
        SEED_HOSPITAL_ADMINS: "admin@valme.example",
        PLATFORM_BOOTSTRAP_EMAIL: "plataforma@aeris.example",
      };
      await seedProduction(createDb(pool), env);
      await seedProduction(createDb(pool), env);

      expect(await itineraries(pool)).toEqual([expected("valme")]);
    });
  });
});

/** Un miembro sin inscripciones y las altas sobre él, por posición del curso. */
async function newMember(pool: pg.Pool, hospitalId: string, email: string) {
  const db = createDb(pool);
  const id = uuidv7();
  const accountId = await db.transaction((tx) => ensureAccount(tx, email));
  await db
    .insert(membership)
    .values({ id, hospitalId, accountId, alias: email.slice(0, 30), status: "active" });
  const courses = await findCourses(db, hospitalId);
  const enroll = (position: number, role: EnrollmentRole, joinDate: string | null = null) =>
    db.transaction((tx) =>
      addEnrollment(
        tx,
        {
          hospitalId,
          membershipId: id,
          courseId: courses[position - 1]?.id ?? "",
          role,
          joinDate,
        },
        TODAY,
      ),
    );
  return { id, enroll, db };
}

const conflict = { code: "EnrollmentConflict", status: 409 };
const adminResident = { code: "23514", constraint: "membership_admin_not_resident" };

// Cubre: CA-CUR-09
describe("inscripciones", () => {
  it("admite residente de R4 y tutor de R1, y rechaza las incompatibles", async () => {
    await withMigrated(async (pool) => {
      const { hospitalId } = await createHospital(pool, "uno");
      const member = await newMember(pool, hospitalId, "residente@fixture.example");

      await member.enroll(4, "resident");
      await member.enroll(1, "tutor");

      await expect(member.enroll(2, "resident")).rejects.toMatchObject(conflict);
      await expect(member.enroll(4, "tutor")).rejects.toMatchObject(conflict);
      await expect(member.enroll(1, "tutor")).rejects.toMatchObject(conflict);
      expect(await findEnrollments(member.db, hospitalId, member.id)).toHaveLength(2);
    });
  });

  it("compara con el curso actual, no con el guardado", async () => {
    await withMigrated(async (pool) => {
      const { hospitalId } = await createHospital(pool, "uno");
      const member = await newMember(pool, hospitalId, "residente@fixture.example");
      // Guardado R1 hace un año: hoy es de R2.
      await member.enroll(1, "resident", "2025-06-01");

      await expect(member.enroll(2, "tutor")).rejects.toMatchObject(conflict);
      await member.enroll(1, "tutor");
    });
  });

  it("no usa cursos ni miembros de otro hospital", async () => {
    await withMigrated(async (pool) => {
      const a = await createHospital(pool, "uno");
      const b = await createHospital(pool, "dos");
      const db = createDb(pool);
      const [foreign] = await findCourses(db, b.hospitalId);
      const input = { membershipId: a.membershipIds[0] ?? "", role: "tutor", joinDate: null } as const;

      for (const hospitalId of [a.hospitalId, b.hospitalId]) {
        await expect(
          db.transaction((tx) =>
            addEnrollment(tx, { ...input, hospitalId, courseId: foreign?.id ?? "" }, TODAY),
          ),
        ).rejects.toMatchObject({ code: "NotFound" });
      }
    });
  });

  it("un administrador puede ser tutor, pero no residente", async () => {
    await withMigrated(async (pool) => {
      const { hospitalId, membershipIds } = await createHospital(pool, "uno");
      const db = createDb(pool);
      const [course] = await findCourses(db, hospitalId);
      const enroll = (role: EnrollmentRole) =>
        db.transaction((tx) =>
          addEnrollment(
            tx,
            {
              hospitalId,
              membershipId: membershipIds[0] ?? "",
              courseId: course?.id ?? "",
              role,
              joinDate: null,
            },
            TODAY,
          ),
        );

      await expect(enroll("resident")).rejects.toMatchObject(conflict);
      await enroll("tutor");

      // La base de datos lo impide también sin pasar por el servicio.
      const member = await newMember(pool, hospitalId, "residente@fixture.example");
      await member.enroll(1, "resident");
      await expect(
        pool.query("update membership set is_admin = true where id = $1", [member.id]),
      ).rejects.toMatchObject(adminResident);
      await expect(
        pool.query(
          `insert into enrollment (id, hospital_id, membership_id, itinerary_id, course_id, role)
           values ($1, $2, $3, $4, $5, 'resident')`,
          [uuidv7(), hospitalId, membershipIds[0], course?.itineraryId, course?.id],
        ),
      ).rejects.toMatchObject(adminResident);
    });
  });

  it("dos altas a la vez como residente: solo una entra", async () => {
    await withMigrated(async (pool) => {
      const { hospitalId } = await createHospital(pool, "uno");
      const member = await newMember(pool, hospitalId, "residente@fixture.example");

      const results = await Promise.allSettled([
        member.enroll(1, "resident"),
        member.enroll(2, "resident"),
      ]);

      expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
      expect(results.find((r) => r.status === "rejected")).toMatchObject({ reason: conflict });
    });
  });
});
