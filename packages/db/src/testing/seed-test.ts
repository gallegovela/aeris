import { fileURLToPath } from "node:url";
import { and, eq, isNull, sql } from "drizzle-orm";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import { readDbEnv, runCli } from "../cli/env.js";
import { createDb, createPool } from "../client.js";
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
import { hospital, membership, platformRoleAssignment } from "../schema/core.js";
import {
  ADMINS,
  BIBLIOGRAPHY,
  CASES,
  HOSPITALS,
  MEMBERS,
  MODULES,
  PILOT_MODULE_ID,
  PLATFORM_EMAIL,
  QUESTIONS,
} from "./fixtures.js";

async function ensureMembership(
  tx: Tx,
  hospitalId: string,
  input: { email: string; role: string; alias: string; course?: number },
): Promise<void> {
  const accountId = await ensureAccount(tx, input.email);
  const existing = await tx
    .select({ id: membership.id })
    .from(membership)
    .where(and(eq(membership.hospitalId, hospitalId), eq(membership.accountId, accountId)));
  if (existing.length > 0) return;

  await tx.insert(membership).values({
    id: uuidv7(),
    hospitalId,
    accountId,
    alias: input.alias,
    role: input.role,
    status: "active",
    course: input.course ?? null,
  });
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
    await ensureMembership(tx, existing.id, { email, role: "admin", alias });
  }
  return existing.id;
}

async function seedContent(tx: Tx, hospitalId: string): Promise<void> {
  for (const { courses, ...module } of MODULES) {
    await tx
      .insert(studyModule)
      .values({ ...module, hospitalId })
      .onConflictDoNothing();
    for (const course of courses) {
      await tx
        .insert(moduleCourse)
        .values({ hospitalId, moduleId: module.id, course })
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

/** Idempotente: solo inserta lo que falta y no sobrescribe. */
export async function seedTest(db: NodePgDatabase): Promise<void> {
  if (process.env.NODE_ENV === "production") {
    throw new Error("El seed de pruebas no se ejecuta en producción");
  }
  await db.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended('aeris:seed', 0))`);

    const ids = { valme: "", prueba: "" };
    for (const { slug, name } of HOSPITALS) ids[slug] = await ensureHospital(tx, slug, name);
    for (const member of MEMBERS) await ensureMembership(tx, ids[member.hospital], member);

    await tx
      .insert(platformRoleAssignment)
      .values({ accountId: await ensureAccount(tx, PLATFORM_EMAIL), role: "platform_admin" })
      .onConflictDoNothing();

    await seedContent(tx, ids.valme);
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
