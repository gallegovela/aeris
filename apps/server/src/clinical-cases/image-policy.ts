// Un residente lee la imagen de la versión actual de un caso publicado de un
// módulo que ve como residente (RF-CAS-09). No lee datos privados.
import { casesUsingImage } from "@aeris/db";
import type { ImageReadPolicy } from "../files/read-policies.js";
import { residentModule } from "./access.js";

export const caseImagePolicy: ImageReadPolicy = async ({ db, actor, hospitalId, fileId }) => {
  const uses = await casesUsingImage(db, hospitalId, fileId);
  for (const moduleId of new Set(uses.map((use) => use.moduleId))) {
    if (await residentModule(db, actor, hospitalId, moduleId)) return true;
  }
  return false;
};
