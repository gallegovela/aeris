// Punto de extensión de la lectura de imágenes (specs/files/design.md).
import type { Actor, ImagePurpose } from "@aeris/shared";
import type { AppDeps } from "../app.js";
import { caseImagePolicy } from "../clinical-cases/image-policy.js";
import { attemptImagePolicy } from "../practice/image-policy.js";
import { questionImagePolicy } from "../question-bank/image-policy.js";

/**
 * Se llama solo para una membresía activa que no es administrador ni tutor, con
 * un fichero de ese propósito y de su hospital. Devuelve `true` solo si un
 * contenido que el actor puede ver ahora usa ese `fileId`; filtra siempre por
 * `hospitalId`. Un error se propaga, nunca permite.
 */
export type ImageReadPolicy = (input: {
  db: AppDeps["db"];
  actor: Actor;
  hospitalId: string;
  fileId: string;
  now: Date;
}) => Promise<boolean>;

export type ImageReadPolicies = Partial<Record<ImagePurpose, ImageReadPolicy>>;

/** Cada pieza de contenido añade la suya. */
export const IMAGE_READ_POLICIES: ImageReadPolicies = {
  question_image: async (input) =>
    (await questionImagePolicy(input)) || attemptImagePolicy(input),
  case_image: caseImagePolicy,
};
