// Contrato de ficheros: límites, tipos, esquemas y aviso de anonimización.
import { z } from "zod";

export const MB = 1024 * 1024;
export const IMAGE_INPUT_MAX_BYTES = 12 * MB;
export const IMAGE_OUTPUT_MAX_BYTES = 8 * MB;
export const IMAGE_MAX_SIDE = 2560;
export const IMAGE_MAX_PIXELS = 100_000_000;
export const PROOF_MAX_BYTES = 8 * MB;
export const IMAGE_MIMES = ["image/jpeg", "image/png", "image/webp"] as const;
export const PROOF_MIMES = [...IMAGE_MIMES, "application/pdf"] as const;

export const imagePurposeSchema = z.enum(["question_image", "case_image"]);
export type ImagePurpose = z.infer<typeof imagePurposeSchema>;
export type FilePurpose = ImagePurpose | "achievement_proof";

export const fileRefSchema = z.object({
  id: z.uuid(),
  mime: z.enum(PROOF_MIMES),
  bytes: z.number().int().nonnegative(),
});
export type FileRef = z.infer<typeof fileRefSchema>;

export const PRIVACY_NOTICE = "Sin datos de pacientes ni identificadores innecesarios.";
export const IMAGE_PRIVACY_NOTICE =
  "Revisa los textos visibles: eliminar metadatos no borra nombres impresos en la imagen.";
