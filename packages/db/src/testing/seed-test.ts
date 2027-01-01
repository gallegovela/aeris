import { fileURLToPath } from "node:url";
import { addDays, DEFAULT_ITINERARY, madridToday } from "@aeris/shared";
import { and, eq, inArray, isNull, sql } from "drizzle-orm";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import { readDbEnv, runCli } from "../cli/env.js";
import { createDb, createPool } from "../client.js";
import { findCourses, insertDefaultItinerary } from "../courses.js";
import { ensureAccount, insertHospitalWithAdmins, type Tx } from "../hospitals.js";
import { uuidv7 } from "../id.js";
import {
  clinicalCase,
  clinicalCaseVersion,
  moduleCourse,
  moduleLink,
  question,
  questionVersion,
  studyModule,
} from "../schema/content.js";
import {
  account,
  hospital,
  invitation,
  membership,
  platformRoleAssignment,
} from "../schema/core.js";
import { enrollment, invitationCourse } from "../schema/courses.js";
import {
  ACCESS_DAYS_AGO,
  ADMINS,
  BIBLIOGRAPHY,
  CASES,
  type FixtureMember,
  HOSPITALS,
  MEMBERS,
  MODULES,
  PILOT_MODULE_ID,
  PLATFORM_EMAIL,
  QUESTIONS,
  SEED_INVITATIONS,
} from "./fixtures.js";

/** Un instante de hace `days` días en Madrid. */
function daysAgo(days: number): Date {
  const now = new Date();
  return days === 0 ? now : new Date(`${addDays(madridToday(now), -days)}T12:00:00Z`);
}

async function ensureMembership(
  tx: Tx,
  hospitalId: string,
  input: { email: string; alias: string; isAdmin?: boolean; createdAt?: Date },
): Promise<string> {
  const accountId = await ensureAccount(tx, input.email);
  const [existing] = await tx
    .select({ id: membership.id })
    .from(membership)
    .where(and(eq(membership.hospitalId, hospitalId), eq(membership.accountId, accountId)));
  if (existing) return existing.id;

  const id = uuidv7();
  await tx.insert(membership).values({
    id,
    hospitalId,
    accountId,
    alias: input.alias,
    isAdmin: input.isAdmin ?? false,
    status: "active",
    ...(input.createdAt ? { createdAt: input.createdAt } : {}),
  });
  return id;
}

/** Los cursos del itinerario por defecto, en orden; los crea si faltan. */
async function ensureCourses(
  tx: Tx,
  hospitalId: string,
): Promise<{ itineraryId: string; courseIds: string[] }> {
  const courses = (await findCourses(tx, hospitalId)).filter(
    (course) => course.itineraryName === DEFAULT_ITINERARY.name,
  );
  const [first] = courses;
  if (!first) return insertDefaultItinerary(tx, hospitalId);
  return { itineraryId: first.itineraryId, courseIds: courses.map((course) => course.id) };
}

function courseAt(courseIds: string[], position: number): string {
  const id = courseIds[position - 1];
  if (!id) throw new Error("Falta un curso del itinerario");
  return id;
}

async function ensureMember(tx: Tx, hospitalId: string, member: FixtureMember): Promise<void> {
  // Antiguos: quedan fuera de las altas recientes del panel.
  const veteran = /^residente[345]@/.test(member.email);
  const membershipId = await ensureMembership(tx, hospitalId, {
    ...member,
    ...(veteran ? { createdAt: daysAgo(90) } : {}),
  });
  const { itineraryId, courseIds } = await ensureCourses(tx, hospitalId);
  for (const position of member.courses) {
    await tx
      .insert(enrollment)
      .values({
        id: uuidv7(),
        hospitalId,
        membershipId,
        itineraryId,
        courseId: courseAt(courseIds, position),
        role: member.role,
      })
      .onConflictDoNothing();
  }
}

async function ensureHospital(tx: Tx, slug: "valme" | "prueba", name: string): Promise<string> {
  const [existing] = await tx
    .select({ id: hospital.id })
    .from(hospital)
    .where(eq(hospital.slug, slug));
  if (!existing) {
    const created = await insertHospitalWithAdmins(tx, {
      name,
      slug,
      adminEmails: [...ADMINS[slug]],
    });
    return created.hospitalId;
  }
  for (const email of ADMINS[slug]) {
    const alias = email.split("@")[0] ?? email;
    await ensureMembership(tx, existing.id, { email, alias, isAdmin: true });
  }
  return existing.id;
}

async function seedContent(tx: Tx, hospitalId: string): Promise<void> {
  const { itineraryId, courseIds } = await ensureCourses(tx, hospitalId);
  for (const { courses, ...module } of MODULES) {
    await tx
      .insert(studyModule)
      .values({ ...module, hospitalId, itineraryId })
      .onConflictDoNothing();
    for (const position of courses) {
      await tx
        .insert(moduleCourse)
        .values({
          hospitalId,
          itineraryId,
          moduleId: module.id,
          courseId: courseAt(courseIds, position),
        })
        .onConflictDoNothing();
    }
  }

  for (const link of BIBLIOGRAPHY) {
    await tx
      .insert(moduleLink)
      .values({ ...link, hospitalId, moduleId: PILOT_MODULE_ID, kind: "bibliography" })
      .onConflictDoNothing();
  }

  for (const { id, versionId, position, topic, ...content } of QUESTIONS) {
    await tx
      .insert(question)
      .values({ id, hospitalId, moduleId: PILOT_MODULE_ID, position, topic })
      .onConflictDoNothing();
    await tx
      .insert(questionVersion)
      .values({ ...content, id: versionId, hospitalId, questionId: id, version: 1 })
      .onConflictDoNothing();
    // Una pregunta ya editada no vuelve a la versión 1.
    await tx
      .update(question)
      .set({ currentVersionId: versionId })
      .where(and(eq(question.id, id), isNull(question.currentVersionId)));
  }

  for (const { id, versionId, ...content } of CASES) {
    await tx
      .insert(clinicalCase)
      .values({ id, hospitalId, moduleId: PILOT_MODULE_ID })
      .onConflictDoNothing();
    await tx
      .insert(clinicalCaseVersion)
      .values({ ...content, id: versionId, hospitalId, caseId: id, version: 1, published: true })
      .onConflictDoNothing();
    await tx
      .update(clinicalCase)
      .set({ currentVersionId: versionId })
      .where(and(eq(clinicalCase.id, id), isNull(clinicalCase.currentVersionId)));
  }
}

/** Los accesos, solo donde no hay fecha. */
async function seedAccess(tx: Tx, ids: Record<"valme" | "prueba", string>): Promise<void> {
  for (const { hospital: slug, email, days } of ACCESS_DAYS_AGO) {
    const accountId = await ensureAccount(tx, email);
    await tx
      .update(membership)
      .set({ lastAccessOn: addDays(madridToday(new Date()), -days) })
      .where(
        and(
          eq(membership.hospitalId, ids[slug]),
          eq(membership.accountId, accountId),
          isNull(membership.lastAccessOn),
        ),
      );
  }
}

/** Invitaciones del tutor a R2; no crean membresías. */
async function seedInvitations(tx: Tx, hospitalId: string): Promise<void> {
  const { itineraryId, courseIds } = await ensureCourses(tx, hospitalId);
  const [tutor] = await tx
    .select({ id: membership.id })
    .from(membership)
    .innerJoin(account, eq(account.id, membership.accountId))
    .where(and(eq(membership.hospitalId, hospitalId), eq(account.email, "tutor@valme.example")));
  if (!tutor) throw new Error("Falta el tutor del seed");

  for (const { id, email, alias, createdDaysAgo, usedDaysAgo } of SEED_INVITATIONS) {
    // Como al invitar (RF-CUR-13).
    await ensureAccount(tx, email);
    const createdAt = daysAgo(createdDaysAgo);
    const inserted = await tx
      .insert(invitation)
      .values({
        id,
        hospitalId,
        email,
        alias,
        createdBy: tutor.id,
        createdAt,
        usedAt: usedDaysAgo === null ? null : daysAgo(usedDaysAgo),
      })
      .onConflictDoNothing()
      .returning({ id: invitation.id });
    if (inserted.length === 0) continue;
    await tx.insert(invitationCourse).values({
      hospitalId,
      invitationId: id,
      itineraryId,
      courseId: courseAt(courseIds, 2),
      role: "resident",
      grantedOn: madridToday(createdAt),
    });
  }
}

/** Idempotente: solo inserta lo que falta y no sobrescribe. */
export async function seedTest(db: NodePgDatabase): Promise<void> {
  if (process.env.NODE_ENV === "production") {
    throw new Error("El seed de pruebas no se ejecuta en producción");
  }
  await db.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended('aeris:seed', 0))`);

    const ids = { valme: "", prueba: "" };
    for (const { slug, name } of HOSPITALS) ids[slug] = await ensureHospital(tx, slug, name);
    for (const member of MEMBERS) await ensureMember(tx, ids[member.hospital], member);

    await tx
      .insert(platformRoleAssignment)
      .values({ accountId: await ensureAccount(tx, PLATFORM_EMAIL), role: "platform_admin" })
      .onConflictDoNothing();

    await seedContent(tx, ids.valme);
    await seedAccess(tx, ids);
    await seedInvitations(tx, ids.valme);

    // Sin ellos, cada cuenta sembrada tendría que completar sus datos al entrar.
    const seeded = [
      ...ADMINS.valme,
      ...ADMINS.prueba,
      ...MEMBERS.map((member) => member.email),
      PLATFORM_EMAIL,
    ];
    await tx
      .update(account)
      .set({ firstName: "Nombre", lastName: "Apellidos ficticios" })
      .where(
        and(inArray(account.email, seeded), isNull(account.firstName), isNull(account.lastName)),
      );
  });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  await runCli(async () => {
    const { databaseUrl, schema } = readDbEnv(process.env);
    const pool = createPool(databaseUrl, schema);
    try {
      await seedTest(createDb(pool));
      return "seed de pruebas cargado";
    } finally {
      await pool.end();
    }
  });
}
