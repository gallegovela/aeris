// Contratos del estudio guiado (RF-PRA-01 a 08). Sin confirmar, `answer` es
// `null`: la solución no sale del servidor.
import { z } from "zod";
import { letterSchema } from "./questions.schema.js";

export const studyProgressSchema = z.object({ done: z.number().int(), total: z.number().int() });

export const studyMapItemSchema = z.object({
  questionId: z.uuid(),
  position: z.number().int(),
  status: z.enum(["pending", "ok", "ko"]),
  favorite: z.boolean(),
  doubtful: z.boolean(),
});
export type StudyMapItem = z.infer<typeof studyMapItemSchema>;

export const studyStateSchema = z.object({
  module: z.object({ id: z.uuid(), name: z.string() }),
  /** Vigentes, por `position`. */
  items: z.array(studyMapItemSchema),
  /** `null` solo sin preguntas. */
  resumeQuestionId: z.uuid().nullable(),
  progress: studyProgressSchema,
});
export type StudyState = z.infer<typeof studyStateSchema>;

export const studyQuestionSchema = z.object({
  questionId: z.uuid(),
  versionId: z.uuid(),
  position: z.number().int(),
  topic: z.string(),
  stem: z.string(),
  options: z.array(z.string()),
  imageFileId: z.uuid().nullable(),
  imageUrl: z.string().nullable(),
  /** `null` sin confirmar. */
  answer: z
    .object({
      selected: letterSchema,
      correct: letterSchema,
      explanation: z.string(),
      reference: z.string(),
      sourceUrl: z.string().nullable(),
    })
    .nullable(),
});
export type StudyQuestion = z.infer<typeof studyQuestionSchema>;

export const confirmInputSchema = z.strictObject({ selected: letterSchema, versionId: z.uuid() });
export type ConfirmInput = z.infer<typeof confirmInputSchema>;

export const confirmResultSchema = z.object({
  alreadyConfirmed: z.boolean(),
  question: studyQuestionSchema,
  progress: studyProgressSchema,
});
export type ConfirmResult = z.infer<typeof confirmResultSchema>;

export const cursorInputSchema = z.strictObject({ questionId: z.uuid() });

export const marksInputSchema = z.strictObject({ favorite: z.boolean(), doubtful: z.boolean() });
export type MarksInput = z.infer<typeof marksInputSchema>;

export const studyParamsSchema = z.object({ moduleId: z.uuid() });
export const studyQuestionParamsSchema = z.object({ moduleId: z.uuid(), questionId: z.uuid() });
