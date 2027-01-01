// El titular de un intento lee la imagen de la versión congelada en él, mientras
// siga viendo el módulo como residente (RF-BNK-11).
import { asOwner, listAttemptImageModules } from "@aeris/db/private";
import type { ImageReadPolicy } from "../files/read-policies.js";
import { findResidentModule } from "./access.js";

export const attemptImagePolicy: ImageReadPolicy = async ({ db, actor, fileId }) => {
  if (!actor.membership) return false;
  const scope = asOwner(actor);
  for (const moduleId of await listAttemptImageModules(db, scope, fileId)) {
    if (await findResidentModule(db, actor, scope, moduleId)) return true;
  }
  return false;
};
