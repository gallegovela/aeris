// Contratos de los casos clínicos (RF-CAS-01 y 06).
import { z } from "zod";
import { LETTERS, letterSchema } from "./questions.schema.js";
import { clean } from "./text.js";

const OPTION_ERROR = "Cada opción necesita un texto (máximo 500 caracteres).";
const OPTIONS_COUNT_ERROR = "Pon entre 2 y 6 opciones.";
const REFERENCE_ERROR = "Marca como referencia una de las opciones.";

export const caseInputSchema = z
  .strictObject({
    title: clean(1, 160, "Escribe el título (máximo 160 caracteres)."),
    body: clean(1, 6000, "Escribe la historia clínica (máximo 6.000 caracteres)."),
    options: z
      .array(clean(1, 500, OPTION_ERROR))
      .min(2, OPTIONS_COUNT_ERROR)
      .max(6, OPTIONS_COUNT_ERROR),
    referenceOption: z.enum(LETTERS, REFERENCE_ERROR),
    explanation: clean(1, 4000, "La explicación docente es obligatoria (máximo 4.000 caracteres)."),
    imageFileId: z.uuid().nullable(),
    published: z.boolean(),
  })
  .refine(
    ({ options }) =>
      new Set(options.map((option) => option.replace(/\s+/g, " "))).size === options.length,
    { path: ["options"], message: "Las opciones deben ser distintas." },
  )
  .refine(({ referenceOption, options }) => LETTERS.indexOf(referenceOption) < options.length, {
    path: ["referenceOption"],
    message: REFERENCE_ERROR,
  });
export type CaseInput = z.infer<typeof caseInputSchema>;
export type CaseContent = Omit<CaseInput, "published">;

/** Igualdad de los seis campos de contenido; `options` en orden. */
export function sameCaseContent(a: CaseContent, b: CaseContent): boolean {
  return (
    a.title === b.title &&
    a.body === b.body &&
    a.referenceOption === b.referenceOption &&
    a.explanation === b.explanation &&
    a.imageFileId === b.imageFileId &&
    a.options.length === b.options.length &&
    a.options.every((option, index) => option === b.options[index])
  );
}

const caseModuleSchema = z.object({ id: z.uuid(), name: z.string(), published: z.boolean() });

export const caseStaffListSchema = z.object({
  module: caseModuleSchema,
  canEdit: z.boolean(),
  cases: z.array(
    z.object({
      id: z.uuid(),
      title: z.string(),
      version: z.number().int(),
      published: z.boolean(),
      hasImage: z.boolean(),
    }),
  ),
});
export type CaseStaffList = z.infer<typeof caseStaffListSchema>;

export const caseDetailSchema = z.object({
  id: z.uuid(),
  moduleId: z.uuid(),
  version: z.number().int(),
  published: z.boolean(),
  title: z.string(),
  body: z.string(),
  options: z.array(z.string()),
  referenceOption: letterSchema,
  explanation: z.string(),
  imageFileId: z.uuid().nullable(),
});
export type CaseDetail = z.infer<typeof caseDetailSchema>;

export const caseListSchema = z.object({
  module: z.object({ id: z.uuid(), name: z.string() }),
  cases: z.array(z.object({ id: z.uuid(), title: z.string(), decided: z.boolean() })),
});
export type CaseList = z.infer<typeof caseListSchema>;

export const caseViewSchema = z.object({
  id: z.uuid(),
  moduleId: z.uuid(),
  version: z.number().int(),
  title: z.string(),
  body: z.string(),
  options: z.array(z.string()),
  imageFileId: z.uuid().nullable(),
  decision: z
    .object({ selected: letterSchema, referenceOption: letterSchema, explanation: z.string() })
    .nullable(),
});
export type CaseView = z.infer<typeof caseViewSchema>;

export const caseDecisionInputSchema = z.strictObject({
  version: z.number().int().positive(),
  selected: letterSchema,
});
export type CaseDecisionInput = z.infer<typeof caseDecisionInputSchema>;

export const caseIdSchema = z.object({ id: z.uuid() });
