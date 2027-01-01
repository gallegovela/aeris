// Acceso de residente a un módulo, común al estudio y a los simulacros (RF-PRA-16).
import {
  findModule,
  listModuleRecipients,
  type ModuleRecord,
  startedModules,
} from "@aeris/db";
import { asOwner, type PrivateScope } from "@aeris/db/private";
import { type Actor, DomainError, moduleAccess } from "@aeris/shared";
import type { AppDeps } from "../app.js";

/** El módulo, si el actor lo ve como residente; si no, `null`. Las fechas no intervienen. */
export async function findResidentModule(
  db: AppDeps["db"],
  actor: Actor,
  scope: PrivateScope,
  moduleId: string,
): Promise<ModuleRecord | null> {
  const { hospitalId } = scope;
  const record = await findModule(db, hospitalId, moduleId);
  if (!record) return null;
  const { courses, residents } = await listModuleRecipients(db, hospitalId, moduleId);
  const started = await startedModules(db, hospitalId, scope.ownerMembershipId);
  const target = {
    hospitalId,
    ...record,
    courseIds: courses.map((row) => row.courseId),
    residentIds: residents.map((row) => row.membershipId),
  };
  return moduleAccess(actor, target, started.has(moduleId)).asResident ? record : null;
}

/** El titular y el módulo; quien no lo ve como residente recibe 404. */
export async function studyAccess(
  db: AppDeps["db"],
  actor: Actor,
  moduleId: string,
): Promise<{ scope: PrivateScope; record: ModuleRecord }> {
  const scope = asOwner(actor);
  const record = await findResidentModule(db, actor, scope, moduleId);
  if (!record) throw new DomainError("NotFound");
  return { scope, record };
}
