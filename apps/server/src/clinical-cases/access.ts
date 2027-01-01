// Acceso del residente a los casos de un módulo (RF-CAS-02 y 09).
import {
  findModule,
  listModuleRecipients,
  type ModuleRecord,
  startedModules,
} from "@aeris/db";
import { type Actor, moduleAccess } from "@aeris/shared";
import type { AppDeps } from "../app.js";

/** ¿Ve el actor el módulo como residente? `null` si no existe o no. */
export async function residentModule(
  db: AppDeps["db"],
  actor: Actor,
  hospitalId: string,
  moduleId: string,
): Promise<ModuleRecord | null> {
  const { membership } = actor;
  if (!membership) return null;
  const record = await findModule(db, hospitalId, moduleId);
  if (!record) return null;
  const { courses, residents } = await listModuleRecipients(db, hospitalId, moduleId);
  const started = await startedModules(db, hospitalId, membership.id);
  const target = {
    hospitalId,
    ...record,
    courseIds: courses.map((row) => row.courseId),
    residentIds: residents.map((row) => row.membershipId),
  };
  return moduleAccess(actor, target, started.has(moduleId)).asResident ? record : null;
}
