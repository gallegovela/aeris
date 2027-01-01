// Un residente lee la imagen de la versión actual de una pregunta vigente, o la
// de la versión que él confirmó, de un módulo que ve como residente (RF-BNK-11).
import {
  confirmedImageModules,
  findModule,
  listModuleRecipients,
  questionsUsingImage,
  startedModules,
} from "@aeris/db";
import { moduleAccess } from "@aeris/shared";
import type { ImageReadPolicy } from "../files/read-policies.js";

export const questionImagePolicy: ImageReadPolicy = async ({ db, actor, hospitalId, fileId }) => {
  const { membership } = actor;
  if (!membership) return false;
  const uses = [
    ...(await questionsUsingImage(db, hospitalId, fileId)),
    ...(await confirmedImageModules(db, hospitalId, membership.id, fileId)),
  ];
  if (uses.length === 0) return false;

  const started = await startedModules(db, hospitalId, membership.id);
  for (const moduleId of new Set(uses.map((use) => use.moduleId))) {
    const record = await findModule(db, hospitalId, moduleId);
    if (!record) continue;
    const { courses, residents } = await listModuleRecipients(db, hospitalId, moduleId);
    const target = {
      hospitalId,
      ...record,
      courseIds: courses.map((row) => row.courseId),
      residentIds: residents.map((row) => row.membershipId),
    };
    if (moduleAccess(actor, target, started.has(moduleId)).asResident) return true;
  }
  return false;
};
