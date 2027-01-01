// Contratos del banco de preguntas (RF-BNK-02, 05 y 07). Las longitudes se miden
// en puntos de código, como en `modules.schema.ts`.
import { z } from "zod";
import { httpsUrlSchema } from "./modules.schema.js";

export const LETTERS = ["A", "B", "C", "D", "E", "F"] as const;
export const letterSchema = z.enum(LETTERS);
export type Letter = z.infer<typeof letterSchema>;

/** Saltos de línea normalizados, sin espacios sobrantes y sin `\u0000`. */
const clean = (min: number, max: number, message: string) =>
  z
    .string(message)
    .transform((value) => value.replace(/\r\n?/g, "\n").trim())
    .refine((value) => {
      const { length } = [...value];
      return length >= min && length <= max && !value.includes("\u0000");
    }, message);

const OPTION_ERROR = "Cada opción necesita un texto (máximo 1.000 caracteres).";
const OPTIONS_COUNT_ERROR = "Pon entre 2 y 6 opciones.";

export const questionInputSchema = z
  .strictObject({
    topic: clean(1, 120, "Escribe el tema (máximo 120 caracteres)."),
    stem: clean(1, 4000, "Escribe el enunciado (máximo 4.000 caracteres)."),
    options: z
      .array(clean(1, 1000, OPTION_ERROR))
      .min(2, OPTIONS_COUNT_ERROR)
      .max(6, OPTIONS_COUNT_ERROR),
    correct: z.enum(LETTERS, "Marca como correcta una de las opciones."),
    explanation: clean(
      1,
      4000,
      "El comentario explicativo es obligatorio (máximo 4.000 caracteres).",
    ),
    reference: clean(0, 500, "La referencia admite 500 caracteres como máximo."),
    sourceUrl: httpsUrlSchema.nullable(),
    imageFileId: z.uuid().nullable(),
    imageUrl: httpsUrlSchema.nullable(),
  })
  .refine(
    ({ options }) =>
      new Set(options.map((option) => option.replace(/\s+/g, " "))).size === options.length,
    { path: ["options"], message: "Las opciones deben ser distintas." },
  )
  .refine(({ correct, options }) => LETTERS.indexOf(correct) < options.length, {
    path: ["correct"],
    message: "Marca como correcta una de las opciones.",
  })
  .refine(({ imageFileId, imageUrl }) => !(imageFileId && imageUrl), {
    path: ["imageUrl"],
    message: "Elige una imagen subida o un enlace, no ambos.",
  });
export type QuestionInput = z.infer<typeof questionInputSchema>;

export const questionRowSchema = z.object({
  id: z.uuid(),
  position: z.number().int(),
  topic: z.string(),
  stem: z.string(),
  version: z.number().int(),
  hasImage: z.boolean(),
});
export type QuestionRow = z.infer<typeof questionRowSchema>;

export const questionListSchema = z.object({
  module: z.object({
    id: z.uuid(),
    name: z.string(),
    published: z.boolean(),
    pilotNotice: z.boolean(),
    /** `topicsOf(syllabus)`. */
    topics: z.array(z.string()),
  }),
  canEdit: z.boolean(),
  /** Vigentes, por `position`. */
  questions: z.array(questionRowSchema),
});
export type QuestionList = z.infer<typeof questionListSchema>;

export const questionDetailSchema = z.object({
  id: z.uuid(),
  moduleId: z.uuid(),
  position: z.number().int(),
  version: z.number().int(),
  topic: z.string(),
  stem: z.string(),
  options: z.array(z.string()),
  correct: letterSchema,
  explanation: z.string(),
  reference: z.string(),
  sourceUrl: z.string().nullable(),
  imageFileId: z.uuid().nullable(),
  imageUrl: z.string().nullable(),
});
export type QuestionDetail = z.infer<typeof questionDetailSchema>;

const rowMessage = z.object({ row: z.number().int(), message: z.string() });

export const csvReportSchema = z.object({
  imported: z.number().int(),
  duplicates: z.array(z.object({ row: z.number().int(), stem: z.string() })),
  errors: z.array(rowMessage),
  warnings: z.array(rowMessage),
});
export type CsvReport = z.infer<typeof csvReportSchema>;

export const questionIdSchema = z.object({ id: z.uuid() });

export function outsideSyllabus(topic: string, topics: readonly string[]): boolean {
  return topics.length > 0 && !topics.includes(topic.trim());
}

export const TOPIC_WARNING = "Este tema no está en el temario del módulo.";
