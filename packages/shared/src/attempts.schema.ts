// Contratos de los simulacros (RF-PRA-09 a 15 y 19 a 22). Con el intento abierto
// no hay solución ni nota: no salen del servidor.
import { z } from "zod";
import { letterSchema } from "./questions.schema.js";

export const simulationStatusSchema = z.enum(["all", "answered", "failed", "favorite", "doubtful"]);
export type SimulationStatus = z.infer<typeof simulationStatusSchema>;

/** Límite técnico: un año; evita fechas inválidas. */
export const MAX_MINUTES = 525_600;

export const attemptConfigSchema = z.strictObject({
  /** Sin tope (Q40). */
  count: z.number().int().min(1),
  /** Vacío: todos. */
  topics: z.array(z.string()),
  status: simulationStatusSchema,
  shuffleOptions: z.boolean(),
  /** 0: sin límite. */
  minutes: z.number().int().min(0).max(MAX_MINUTES),
});
export type AttemptConfig = z.infer<typeof attemptConfigSchema>;

const moduleRefSchema = z.object({ id: z.uuid(), name: z.string() });
const resultSchema = z.object({ correct: z.number().int(), score: z.number() });
const statusSchema = z.enum(["open", "submitted", "expired"]);

export const attemptSetupSchema = z.object({
  module: moduleRefSchema,
  /** Preguntas vigentes. */
  total: z.number().int(),
  /** De las vigentes, sin repetir, por orden de aparición. */
  topics: z.array(z.string()),
});
export type AttemptSetup = z.infer<typeof attemptSetupSchema>;

export const attemptSchema = z.object({
  id: z.uuid(),
  module: moduleRefSchema,
  status: statusSchema,
  createdAt: z.iso.datetime(),
  deadlineAt: z.iso.datetime().nullable(),
  closedAt: z.iso.datetime().nullable(),
  /** Solo abierto con límite. */
  remainingSeconds: z.number().int().nullable(),
  /** `null` abierto. */
  result: resultSchema.nullable(),
  items: z.array(
    z.object({
      itemId: z.uuid(),
      position: z.number().int(),
      topic: z.string(),
      stem: z.string(),
      imageFileId: z.uuid().nullable(),
      imageUrl: z.string().nullable(),
      /** `letter` es la letra del banco; el orden del array es el de presentación. */
      options: z.array(z.object({ letter: letterSchema, text: z.string() })),
      /** Letra del banco. */
      selected: letterSchema.nullable(),
      /** `null` abierto. */
      solution: z
        .object({
          correct: letterSchema,
          explanation: z.string(),
          reference: z.string(),
          sourceUrl: z.string().nullable(),
        })
        .nullable(),
    }),
  ),
});
export type Attempt = z.infer<typeof attemptSchema>;
export type AttemptItemView = Attempt["items"][number];

export const attemptSummarySchema = z.object({
  id: z.uuid(),
  module: moduleRefSchema,
  status: statusSchema,
  createdAt: z.iso.datetime(),
  deadlineAt: z.iso.datetime().nullable(),
  closedAt: z.iso.datetime().nullable(),
  total: z.number().int(),
  answered: z.number().int(),
  result: resultSchema.nullable(),
});
export type AttemptSummary = z.infer<typeof attemptSummarySchema>;

export const attemptsResponseSchema = z.object({ attempts: z.array(attemptSummarySchema) });
export type AttemptsResponse = z.infer<typeof attemptsResponseSchema>;

export const saveSelectionSchema = z.strictObject({ selected: letterSchema.nullable() });

export const attemptModuleParamsSchema = z.object({ moduleId: z.uuid() });
export const attemptParamsSchema = z.object({ attemptId: z.uuid() });
export const attemptItemParamsSchema = z.object({ attemptId: z.uuid(), itemId: z.uuid() });
