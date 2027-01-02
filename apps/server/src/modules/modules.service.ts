// Catálogo, ficha, configuración y publicación de módulos. El hospital sale
// siempre del actor y ninguna respuesta lleva avance de otra persona, nombres
// reales ni correos.
import {
  countQuestions,
  type CourseRecord,
  findCourses,
  findModule,
  insertModule,
  listModuleLinks,
  listModuleRecipients,
  listModuleRecords,
  listResidents,
  lockModule,
  type ModuleRecord,
  replaceModuleLinks,
  replaceModuleRecipients,
  setModulePublished,
  startedModules,
  type Tx,
  updateModuleRecord,
  uuidv7,
} from "@aeris/db";
import {
  type Actor,
  can,
  type CreateModule,
  currentCourseId,
  DomainError,
  madridToday,
  type ModuleAccess,
  moduleAccess,
  type ModuleCard,
  type ModuleDetail,
  type ModuleOptions,
  type ModulesResponse,
  paceState,
  type RecipientResident,
  tutorScope,
  type UpdateModule,
} from "@aeris/shared";
import type { AppDeps } from "../app.js";
import { membershipOf, readerOf } from "../courses/courses.service.js";

export type ModuleDeps = Pick<AppDeps, "db"> & { now: () => Date };

type Db = Parameters<typeof findCourses>[0];

type Recipients = { courseIds: string[]; residentIds: string[] };

const NO_RECIPIENTS: Recipients = { courseIds: [], residentIds: [] };

export function byModule(rows: Awaited<ReturnType<typeof listModuleRecipients>>) {
  const map = new Map<string, Recipients>();
  const of = (moduleId: string) => {
    let found = map.get(moduleId);
    if (!found) {
      found = { courseIds: [], residentIds: [] };
      map.set(moduleId, found);
    }
    return found;
  };
  for (const row of rows.courses) of(row.moduleId).courseIds.push(row.courseId);
  for (const row of rows.residents) of(row.moduleId).residentIds.push(row.membershipId);
  return map;
}

/** Lo común a catálogo y ficha, en serie. */
async function loadReadData(db: Db, hospitalId: string, membershipId: string | null) {
  const courses = await findCourses(db, hospitalId);
  const questions = await countQuestions(db, hospitalId);
  const started = membershipId
    ? await startedModules(db, hospitalId, membershipId)
    : new Map<string, number>();
  return { courses, questions, started };
}

function toCard(
  record: ModuleRecord,
  recipients: Recipients,
  data: Awaited<ReturnType<typeof loadReadData>>,
  access: ModuleAccess,
  today: string,
): ModuleCard {
  const questionCount = data.questions.get(record.id) ?? 0;
  const progress = access.asResident
    ? { done: data.started.get(record.id) ?? 0, total: questionCount }
    : null;
  return {
    id: record.id,
    name: record.name,
    cover: record.cover,
    published: record.published,
    itineraryId: record.itineraryId,
    itineraryName: record.itineraryName,
    courses: data.courses
      .filter((course) => recipients.courseIds.includes(course.id))
      .sort((a, b) => a.position - b.position)
      .map(({ id, name }) => ({ id, name })),
    questionCount,
    canEdit: access.canEdit,
    canReadBank: access.staff,
    progress,
    overdue:
      progress !== null &&
      paceState({ ...progress, start: record.startDate, due: record.dueDate, today }).state ===
        "overdue",
  };
}

/** Residentes del itinerario con su curso actual, sin nombres ni correos. */
async function itineraryResidents(
  db: Db,
  hospitalId: string,
  itineraryId: string,
  courses: readonly CourseRecord[],
  today: string,
): Promise<RecipientResident[]> {
  const residents = await listResidents(db, hospitalId, itineraryId);
  return (
    residents
      // Campo a campo: el nombre y el correo no salen de aquí.
      .map(({ membershipId, alias, status, courseId, joinDate }) => {
        const current = currentCourseId(courseId, joinDate, courses, today);
        const courseName = courses.find((course) => course.id === current)?.name ?? "";
        return { membershipId, alias, courseName, status };
      })
      .sort((a, b) => a.alias.localeCompare(b.alias, "es"))
  );
}

/** Administrador o tutor de algún itinerario. */
const teaches = (actor: Actor, asAdmin: boolean) =>
  asAdmin || tutorScope(actor).itineraryIds.length > 0;

export type AccessibleModule = {
  record: ModuleRecord;
  recipients: Recipients;
  access: ModuleAccess;
};

/**
 * Módulos vigentes del hospital de `readerOf(actor)` con `access.visible`, por
 * created_at, id. `started`: el de `startedModules` de quien llama (vacío sin
 * membresía).
 */
export async function listAccessibleModules(
  db: Db,
  actor: Actor,
  started: ReadonlyMap<string, number>,
): Promise<AccessibleModule[]> {
  const { hospitalId } = readerOf(actor);
  const records = await listModuleRecords(db, hospitalId);
  const recipients = byModule(await listModuleRecipients(db, hospitalId));

  return records.flatMap((record) => {
    const target = recipients.get(record.id) ?? NO_RECIPIENTS;
    const access = moduleAccess(
      actor,
      { hospitalId, ...record, ...target },
      started.has(record.id),
    );
    return access.visible ? [{ record, recipients: target, access }] : [];
  });
}

export async function listModules(deps: ModuleDeps, actor: Actor): Promise<ModulesResponse> {
  const { hospitalId, membershipId, asAdmin } = readerOf(actor);
  const today = madridToday(deps.now());
  const data = await loadReadData(deps.db, hospitalId, membershipId);
  const entries = await listAccessibleModules(deps.db, actor, data.started);

  const modules = entries.map(({ record, recipients, access }) =>
    toCard(record, recipients, data, access, today),
  );

  const { membership } = actor;
  return {
    modules,
    staff: teaches(actor, asAdmin),
    canCreate:
      membership?.status === "active" &&
      membership.hospitalId === hospitalId &&
      teaches(actor, membership.isAdmin),
  };
}

export async function getModule(
  deps: ModuleDeps,
  actor: Actor,
  id: string,
): Promise<ModuleDetail> {
  const { hospitalId, membershipId } = readerOf(actor);
  const today = madridToday(deps.now());
  const record = await findModule(deps.db, hospitalId, id);
  if (!record) throw new DomainError("NotFound");

  const target =
    byModule(await listModuleRecipients(deps.db, hospitalId, id)).get(id) ?? NO_RECIPIENTS;
  const data = await loadReadData(deps.db, hospitalId, membershipId);
  const access = moduleAccess(actor, { hospitalId, ...record, ...target }, data.started.has(id));
  if (!access.visible) throw new DomainError("NotFound");

  const links = await listModuleLinks(deps.db, hospitalId, id);
  const residents = access.staff
    ? (
        await itineraryResidents(deps.db, hospitalId, record.itineraryId, data.courses, today)
      ).filter((resident) => target.residentIds.includes(resident.membershipId))
    : null;

  return {
    ...toCard(record, target, data, access, today),
    description: record.description,
    syllabus: record.syllabus,
    startDate: record.startDate,
    dueDate: record.dueDate,
    mandatory: record.mandatory,
    simulationsAllowed: record.simulationsAllowed,
    pilotNotice: record.pilotNotice,
    activities: links
      .filter((link) => link.kind === "activity")
      .map(({ title, url }) => ({ title, url })),
    bibliography: links
      .filter((link) => link.kind === "bibliography")
      .map(({ title, source, url }) => ({ title, source: source ?? "", url })),
    residents,
  };
}

export async function getModuleOptions(deps: ModuleDeps, actor: Actor): Promise<ModuleOptions> {
  const { hospitalId, isAdmin } = membershipOf(actor);
  const today = madridToday(deps.now());
  const courses = await findCourses(deps.db, hospitalId);
  const mine = new Set(tutorScope(actor).itineraryIds);
  const names = new Map(
    courses
      .filter((course) => isAdmin || mine.has(course.itineraryId))
      .map((course) => [course.itineraryId, course.itineraryName]),
  );

  const itineraries: ModuleOptions["itineraries"] = [];
  for (const [id, name] of names) {
    itineraries.push({
      id,
      name,
      courses: courses
        .filter((course) => course.itineraryId === id)
        .map((course) => ({ id: course.id, name: course.name })),
      residents: await itineraryResidents(deps.db, hospitalId, id, courses, today),
    });
  }
  return { itineraries };
}

/** Sin duplicados, y todos del itinerario del módulo. */
async function checkRecipients(
  tx: Tx,
  hospitalId: string,
  itineraryId: string,
  input: Recipients,
): Promise<Recipients> {
  const courseIds = [...new Set(input.courseIds)];
  const residentIds = [...new Set(input.residentIds)];
  const courses = await findCourses(tx, hospitalId);
  const ofItinerary = new Set(
    courses.filter((course) => course.itineraryId === itineraryId).map((course) => course.id),
  );
  const residents = new Set(
    (await listResidents(tx, hospitalId, itineraryId)).map((r) => r.membershipId),
  );
  if (
    !courseIds.every((id) => ofItinerary.has(id)) ||
    !residentIds.every((id) => residents.has(id))
  ) {
    throw new DomainError("RecipientOutsideItinerary");
  }
  return { courseIds, residentIds };
}

function fieldsOf(input: UpdateModule) {
  const { name, cover, description, syllabus, startDate, dueDate } = input;
  const { mandatory, simulationsAllowed, pilotNotice } = input;
  return {
    name,
    cover,
    description,
    syllabus,
    startDate,
    dueDate,
    mandatory,
    simulationsAllowed,
    pilotNotice,
  };
}

export async function createModule(
  deps: ModuleDeps,
  actor: Actor,
  input: CreateModule,
): Promise<{ id: string }> {
  const { hospitalId } = membershipOf(actor);
  const { itineraryId } = input;
  return deps.db.transaction(async (tx) => {
    // Todo itinerario nace con sus cursos.
    const courses = await findCourses(tx, hospitalId);
    if (!courses.some((course) => course.itineraryId === itineraryId)) {
      throw new DomainError("NotFound");
    }
    if (!can(actor, "module.write", { hospitalId, itineraryId })) {
      throw new DomainError("NotFound");
    }
    const recipients = await checkRecipients(tx, hospitalId, itineraryId, input);

    const id = uuidv7();
    await insertModule(tx, { ...fieldsOf(input), id, hospitalId, itineraryId });
    await replaceModuleRecipients(
      tx,
      hospitalId,
      id,
      itineraryId,
      recipients.courseIds,
      recipients.residentIds,
    );
    await replaceModuleLinks(tx, hospitalId, id, input.activities, input.bibliography);
    return { id };
  });
}

/** El módulo bloqueado, si quien llama puede hacer `action` sobre su itinerario. */
async function lockOwn(
  tx: Tx,
  actor: Actor,
  hospitalId: string,
  id: string,
  action: "module.write" | "module.publish",
): Promise<ModuleRecord> {
  const record = await lockModule(tx, hospitalId, id);
  if (!record || !can(actor, action, { hospitalId, itineraryId: record.itineraryId })) {
    throw new DomainError("NotFound");
  }
  return record;
}

export async function updateModule(
  deps: ModuleDeps,
  actor: Actor,
  id: string,
  input: UpdateModule,
): Promise<void> {
  const { hospitalId } = membershipOf(actor);
  await deps.db.transaction(async (tx) => {
    const record = await lockOwn(tx, actor, hospitalId, id, "module.write");
    const recipients = await checkRecipients(tx, hospitalId, record.itineraryId, input);
    if (
      record.published &&
      recipients.courseIds.length === 0 &&
      recipients.residentIds.length === 0
    ) {
      throw new DomainError("NoRecipients");
    }
    await updateModuleRecord(tx, hospitalId, id, fieldsOf(input));
    await replaceModuleRecipients(
      tx,
      hospitalId,
      id,
      record.itineraryId,
      recipients.courseIds,
      recipients.residentIds,
    );
    await replaceModuleLinks(tx, hospitalId, id, input.activities, input.bibliography);
  });
}

export async function setPublished(
  deps: ModuleDeps,
  actor: Actor,
  id: string,
  published: boolean,
): Promise<void> {
  const { hospitalId } = membershipOf(actor);
  await deps.db.transaction(async (tx) => {
    const record = await lockOwn(tx, actor, hospitalId, id, "module.publish");
    // Solo al pasar de borrador a publicado.
    if (published && !record.published) {
      const questions = await countQuestions(tx, hospitalId);
      if ((questions.get(id) ?? 0) === 0) throw new DomainError("NoQuestions");
      const { courses, residents } = await listModuleRecipients(tx, hospitalId, id);
      if (courses.length === 0 && residents.length === 0) throw new DomainError("NoRecipients");
    }
    await setModulePublished(tx, hospitalId, id, published);
  });
}
