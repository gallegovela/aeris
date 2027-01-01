// Casos clínicos: edición y publicación del equipo docente y decisión del
// residente. Las respuestas se construyen campo a campo y ninguna vista docente
// lee decisiones (RF-CAS-04).
import {
  appendCaseVersion,
  type CaseRecord,
  findCase,
  findModule,
  insertCase,
  listCases,
  lockModule,
  type ModuleRecord,
  setCasePublished,
  uuidv7,
} from "@aeris/db";
import { asOwner, decidedVersionIds, findCaseDecision, insertCaseDecision } from "@aeris/db/private";
import {
  type Action,
  type Actor,
  can,
  type CaseDecisionInput,
  type CaseDetail,
  type CaseInput,
  type CaseList,
  type CaseStaffList,
  type CaseView,
  DomainError,
  type Letter,
  LETTERS,
  letterSchema,
  sameCaseContent,
} from "@aeris/shared";
import type { AppDeps } from "../app.js";
import { membershipOf, readerOf } from "../courses/courses.service.js";
import { assertUsableFile } from "../files/files.service.js";
import { residentModule } from "./access.js";

export type CaseDeps = Pick<AppDeps, "db"> & { now: () => Date };

/** El módulo, si quien llama puede hacer `action` sobre su itinerario. */
function own(
  actor: Actor,
  hospitalId: string,
  record: ModuleRecord | null,
  action: Action,
): ModuleRecord {
  if (!record || !can(actor, action, { hospitalId, itineraryId: record.itineraryId })) {
    throw new DomainError("NotFound");
  }
  return record;
}

const assertImage = async (deps: CaseDeps, hospitalId: string, fileId: string | null) => {
  if (fileId === null) return;
  await assertUsableFile(deps.db, { hospitalId, fileId, purpose: "case_image" });
};

export async function listCasesStaff(
  deps: CaseDeps,
  actor: Actor,
  moduleId: string,
): Promise<CaseStaffList> {
  const { hospitalId } = readerOf(actor);
  const record = own(
    actor,
    hospitalId,
    await findModule(deps.db, hospitalId, moduleId),
    "case.read",
  );
  const cases = await listCases(deps.db, hospitalId, moduleId);
  return {
    module: { id: record.id, name: record.name, published: record.published },
    canEdit: can(actor, "case.write", { hospitalId, itineraryId: record.itineraryId }),
    cases: cases.map((item) => ({
      id: item.id,
      title: item.title,
      version: item.version,
      published: item.published,
      hasImage: item.imageFileId !== null,
    })),
  };
}

export async function getCaseStaff(
  deps: CaseDeps,
  actor: Actor,
  id: string,
): Promise<CaseDetail> {
  const { hospitalId } = readerOf(actor);
  const found = await findCase(deps.db, hospitalId, id);
  if (!found) throw new DomainError("NotFound");
  own(actor, hospitalId, await findModule(deps.db, hospitalId, found.moduleId), "case.read");
  return {
    id: found.id,
    moduleId: found.moduleId,
    version: found.version,
    published: found.published,
    title: found.title,
    body: found.body,
    options: found.options,
    referenceOption: found.referenceOption,
    explanation: found.explanation,
    imageFileId: found.imageFileId,
  };
}

export async function createCase(
  deps: CaseDeps,
  actor: Actor,
  moduleId: string,
  input: CaseInput,
): Promise<{ id: string }> {
  const { hospitalId } = membershipOf(actor);
  own(actor, hospitalId, await findModule(deps.db, hospitalId, moduleId), "case.write");
  await assertImage(deps, hospitalId, input.imageFileId);
  return deps.db.transaction(async (tx) => {
    own(actor, hospitalId, await lockModule(tx, hospitalId, moduleId), "case.write");
    const id = uuidv7();
    await insertCase(tx, hospitalId, moduleId, { ...input, id });
    return { id };
  });
}

export async function updateCase(
  deps: CaseDeps,
  actor: Actor,
  id: string,
  input: CaseInput,
): Promise<void> {
  const { hospitalId } = membershipOf(actor);
  const found = await findCase(deps.db, hospitalId, id);
  if (!found) throw new DomainError("NotFound");
  own(actor, hospitalId, await findModule(deps.db, hospitalId, found.moduleId), "case.write");
  await assertImage(deps, hospitalId, input.imageFileId);
  await deps.db.transaction(async (tx) => {
    own(actor, hospitalId, await lockModule(tx, hospitalId, found.moduleId), "case.write");
    // Con el módulo bloqueado: no se repiten versiones.
    const current = await findCase(tx, hospitalId, id);
    if (!current) throw new DomainError("NotFound");
    if (!sameCaseContent(current, input)) {
      await appendCaseVersion(tx, hospitalId, id, { ...input, version: current.version + 1 });
    }
    if (current.published !== input.published) {
      await setCasePublished(tx, hospitalId, id, input.published);
    }
  });
}

export async function listResidentCases(
  deps: CaseDeps,
  actor: Actor,
  moduleId: string,
): Promise<CaseList> {
  const { hospitalId } = membershipOf(actor);
  const record = await residentModule(deps.db, actor, hospitalId, moduleId);
  if (!record) throw new DomainError("NotFound");
  const cases = (await listCases(deps.db, hospitalId, moduleId)).filter((item) => item.published);
  const decided = await decidedVersionIds(
    deps.db,
    asOwner(actor),
    cases.map((item) => item.versionId),
  );
  return {
    module: { id: record.id, name: record.name },
    cases: cases.map((item) => ({
      id: item.id,
      title: item.title,
      decided: decided.has(item.versionId),
    })),
  };
}

/** El caso, solo si está publicado en un módulo que quien llama ve como residente. */
async function visibleCase(deps: CaseDeps, actor: Actor, id: string): Promise<CaseRecord> {
  const { hospitalId } = membershipOf(actor);
  const found = await findCase(deps.db, hospitalId, id);
  if (
    !found?.published ||
    !(await residentModule(deps.db, actor, hospitalId, found.moduleId))
  ) {
    throw new DomainError("NotFound");
  }
  return found;
}

/** Sin decisión, la referencia y la explicación no se copian. */
function viewOf(found: CaseRecord, selected: Letter | null): CaseView {
  return {
    id: found.id,
    moduleId: found.moduleId,
    version: found.version,
    title: found.title,
    body: found.body,
    options: found.options,
    imageFileId: found.imageFileId,
    decision:
      selected === null
        ? null
        : {
            selected,
            referenceOption: found.referenceOption,
            explanation: found.explanation,
          },
  };
}

export async function getResidentCase(
  deps: CaseDeps,
  actor: Actor,
  id: string,
): Promise<CaseView> {
  const found = await visibleCase(deps, actor, id);
  const decision = await findCaseDecision(deps.db, asOwner(actor), found.versionId);
  return viewOf(found, decision ? letterSchema.parse(decision.selected) : null);
}

export async function decideCase(
  deps: CaseDeps,
  actor: Actor,
  id: string,
  input: CaseDecisionInput,
): Promise<CaseView> {
  const found = await visibleCase(deps, actor, id);
  if (input.version !== found.version) throw new DomainError("CaseChanged");
  if (LETTERS.indexOf(input.selected) >= found.options.length) {
    throw new DomainError("ValidationError");
  }
  // Queda siempre en la versión que el residente vio: no hace falta cerrojo.
  const inserted = await insertCaseDecision(deps.db, asOwner(actor), {
    caseVersionId: found.versionId,
    selected: input.selected,
    decidedAt: deps.now(),
  });
  if (!inserted) throw new DomainError("AlreadyDecided");
  return viewOf(found, input.selected);
}
