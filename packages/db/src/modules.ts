// Módulos formativos, destinatarios y enlaces. Todo filtrado por `hospital_id`;
// los retirados no existen. Aquí no se importa nada privado.
import { and, asc, count, eq, isNull, sql } from "drizzle-orm";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import type { Tx } from "./hospitals.js";
import { uuidv7 } from "./id.js";
import {
  moduleCourse,
  moduleLink,
  moduleResident,
  question,
  studyModule,
} from "./schema/content.js";
import { itinerary } from "./schema/courses.js";
import { questionConfirmation } from "./schema/practice.js";

type Db = NodePgDatabase | Tx;

export type ModuleRecord = {
  id: string;
  itineraryId: string;
  itineraryName: string;
  name: string;
  cover: number;
  description: string;
  syllabus: string;
  startDate: string | null;
  dueDate: string | null;
  mandatory: boolean;
  simulationsAllowed: boolean;
  pilotNotice: boolean;
  published: boolean;
};

export type ModuleFields = Omit<
  ModuleRecord,
  "id" | "itineraryId" | "itineraryName" | "published"
>;

export type ModuleLink = {
  kind: "activity" | "bibliography";
  title: string;
  source: string | null;
  url: string;
};

const current = (hospitalId: string) =>
  and(eq(studyModule.hospitalId, hospitalId), isNull(studyModule.retiredAt));
const byId = (hospitalId: string, id: string) =>
  and(current(hospitalId), eq(studyModule.id, id));

function selectModules(db: Db) {
  return db
    .select({
      id: studyModule.id,
      itineraryId: studyModule.itineraryId,
      itineraryName: itinerary.name,
      name: studyModule.name,
      cover: studyModule.cover,
      description: studyModule.description,
      syllabus: studyModule.syllabus,
      startDate: studyModule.startDate,
      dueDate: studyModule.dueDate,
      mandatory: studyModule.mandatory,
      simulationsAllowed: studyModule.simulationsAllowed,
      pilotNotice: studyModule.pilotNotice,
      published: studyModule.published,
    })
    .from(studyModule)
    .innerJoin(
      itinerary,
      and(
        eq(itinerary.hospitalId, studyModule.hospitalId),
        eq(itinerary.id, studyModule.itineraryId),
      ),
    );
}

export async function listModuleRecords(db: Db, hospitalId: string): Promise<ModuleRecord[]> {
  return selectModules(db)
    .where(current(hospitalId))
    .orderBy(asc(studyModule.createdAt), asc(studyModule.id));
}

export async function findModule(
  db: Db,
  hospitalId: string,
  id: string,
): Promise<ModuleRecord | null> {
  const [row] = await selectModules(db).where(byId(hospitalId, id));
  return row ?? null;
}

/** Bloqueado hasta el final de la transacción. */
export async function lockModule(
  tx: Tx,
  hospitalId: string,
  id: string,
): Promise<ModuleRecord | null> {
  const [row] = await selectModules(tx)
    .where(byId(hospitalId, id))
    .for("update", { of: studyModule });
  return row ?? null;
}

export async function listModuleRecipients(
  db: Db,
  hospitalId: string,
  moduleId?: string,
): Promise<{
  courses: { moduleId: string; courseId: string }[];
  residents: { moduleId: string; membershipId: string }[];
}> {
  // En serie: dentro de una transacción hay una sola conexión.
  const courses = await db
    .select({ moduleId: moduleCourse.moduleId, courseId: moduleCourse.courseId })
    .from(moduleCourse)
    .where(
      and(
        eq(moduleCourse.hospitalId, hospitalId),
        moduleId === undefined ? undefined : eq(moduleCourse.moduleId, moduleId),
      ),
    );
  const residents = await db
    .select({ moduleId: moduleResident.moduleId, membershipId: moduleResident.membershipId })
    .from(moduleResident)
    .where(
      and(
        eq(moduleResident.hospitalId, hospitalId),
        moduleId === undefined ? undefined : eq(moduleResident.moduleId, moduleId),
      ),
    );
  return { courses, residents };
}

/** Ordenados por tipo y posición. */
export async function listModuleLinks(
  db: Db,
  hospitalId: string,
  moduleId: string,
): Promise<ModuleLink[]> {
  const rows = await db
    .select({
      kind: moduleLink.kind,
      title: moduleLink.title,
      source: moduleLink.source,
      url: moduleLink.url,
    })
    .from(moduleLink)
    .where(and(eq(moduleLink.hospitalId, hospitalId), eq(moduleLink.moduleId, moduleId)))
    .orderBy(asc(moduleLink.kind), asc(moduleLink.position));
  // Los valores de `kind` los garantiza la restricción de la tabla.
  return rows as ModuleLink[];
}

/** Preguntas vigentes por módulo. */
export async function countQuestions(db: Db, hospitalId: string): Promise<Map<string, number>> {
  const rows = await db
    .select({ moduleId: question.moduleId, total: count() })
    .from(question)
    .where(and(eq(question.hospitalId, hospitalId), isNull(question.retiredAt)))
    .groupBy(question.moduleId);
  return new Map(rows.map((row) => [row.moduleId, row.total]));
}

/**
 * Una entrada por módulo empezado (con alguna confirmación, también de
 * retiradas); el valor cuenta solo las preguntas vigentes.
 */
export async function startedModules(
  db: Db,
  hospitalId: string,
  membershipId: string,
): Promise<Map<string, number>> {
  const rows = await db
    .select({
      moduleId: question.moduleId,
      done: sql<number>`count(*) filter (where ${question.retiredAt} is null)`.mapWith(Number),
    })
    .from(questionConfirmation)
    .innerJoin(
      question,
      and(
        eq(question.hospitalId, questionConfirmation.hospitalId),
        eq(question.id, questionConfirmation.questionId),
      ),
    )
    .where(
      and(
        eq(questionConfirmation.hospitalId, hospitalId),
        eq(questionConfirmation.membershipId, membershipId),
      ),
    )
    .groupBy(question.moduleId);
  return new Map(rows.map((row) => [row.moduleId, row.done]));
}

/** Nace en borrador. */
export async function insertModule(
  tx: Tx,
  input: ModuleFields & { id: string; hospitalId: string; itineraryId: string },
): Promise<void> {
  await tx.insert(studyModule).values({ ...input, published: false });
}

export async function updateModuleRecord(
  tx: Tx,
  hospitalId: string,
  id: string,
  fields: ModuleFields,
): Promise<void> {
  await tx.update(studyModule).set(fields).where(byId(hospitalId, id));
}

export async function setModulePublished(
  tx: Tx,
  hospitalId: string,
  id: string,
  published: boolean,
): Promise<void> {
  await tx.update(studyModule).set({ published }).where(byId(hospitalId, id));
}

export async function replaceModuleRecipients(
  tx: Tx,
  hospitalId: string,
  moduleId: string,
  itineraryId: string,
  courseIds: readonly string[],
  residentIds: readonly string[],
): Promise<void> {
  await tx
    .delete(moduleCourse)
    .where(and(eq(moduleCourse.hospitalId, hospitalId), eq(moduleCourse.moduleId, moduleId)));
  await tx
    .delete(moduleResident)
    .where(and(eq(moduleResident.hospitalId, hospitalId), eq(moduleResident.moduleId, moduleId)));
  if (courseIds.length > 0) {
    await tx
      .insert(moduleCourse)
      .values(courseIds.map((courseId) => ({ hospitalId, moduleId, itineraryId, courseId })));
  }
  if (residentIds.length > 0) {
    await tx
      .insert(moduleResident)
      .values(residentIds.map((membershipId) => ({ hospitalId, moduleId, membershipId })));
  }
}

/** Posiciones desde 1 en cada tipo; una fuente vacía se guarda como `NULL`. */
export async function replaceModuleLinks(
  tx: Tx,
  hospitalId: string,
  moduleId: string,
  activities: readonly { title: string; url: string }[],
  bibliography: readonly { title: string; source: string; url: string }[],
): Promise<void> {
  await tx
    .delete(moduleLink)
    .where(and(eq(moduleLink.hospitalId, hospitalId), eq(moduleLink.moduleId, moduleId)));
  const common = { hospitalId, moduleId };
  const rows = [
    ...activities.map(({ title, url }, index) => ({
      ...common,
      id: uuidv7(),
      kind: "activity",
      position: index + 1,
      title,
      source: null,
      url,
    })),
    ...bibliography.map(({ title, source, url }, index) => ({
      ...common,
      id: uuidv7(),
      kind: "bibliography",
      position: index + 1,
      title,
      source: source || null,
      url,
    })),
  ];
  if (rows.length > 0) await tx.insert(moduleLink).values(rows);
}
