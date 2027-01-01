// Contratos de logros y validación (RF-LOG-01..16). Las respuestas para docentes
// llevan solo el alias: son `strictObject`.
import { z } from "zod";
import { ERRORS } from "./errors.js";
import { ACHIEVEMENT_CATEGORIES, type AchievementCategory } from "./ranking.js";
import { clean } from "./text.js";

export const ACHIEVEMENT_STATUSES = ["pending", "validated", "returned"] as const;
export type AchievementStatus = (typeof ACHIEVEMENT_STATUSES)[number];

export const CATEGORY_LABELS: Record<AchievementCategory, string> = {
  publication: "Publicación",
  research: "Trabajo de investigación",
  congress: "Comunicación a congreso",
  course: "Curso certificado",
  clinical_session: "Sesión clínica",
  other: "Otro mérito",
};

export const STATUS_LABELS: Record<AchievementStatus, string> = {
  pending: "Pendiente",
  validated: "Validado",
  returned: "Devuelto",
};

export const PROOF_VISIBILITY_NOTICE =
  "Los administradores del hospital y de la plataforma y los tutores de tu curso podrán ver el documento completo, con todo lo que figure en él.";

export const RETURN_COMMENT_REQUIRED = ERRORS.CommentRequired.message;

const DONE_ON_ERROR = "Indica la fecha de realización.";

export const achievementInputSchema = z.strictObject({
  category: z.enum(ACHIEVEMENT_CATEGORIES, "Elige una categoría."),
  title: clean(1, 200, "Escribe el título (máximo 200 caracteres)."),
  doneOn: z.iso.date(DONE_ON_ERROR).refine((day) => day >= "1900-01-01", DONE_ON_ERROR),
  /** Vacía: se guarda `null`. */
  description: clean(0, 2000, "La descripción admite 2.000 caracteres como máximo."),
  proofFileId: z.uuid("Adjunta el justificante."),
});
export type AchievementInput = z.infer<typeof achievementInputSchema>;

const revision = z.number().int().positive();

export const reviewInputSchema = z.discriminatedUnion("decision", [
  z.strictObject({ decision: z.literal("validate"), revision }),
  z.strictObject({
    decision: z.literal("return"),
    revision,
    comment: clean(0, 1000, "El comentario admite 1.000 caracteres como máximo."),
  }),
]);
export type ReviewInput = z.infer<typeof reviewInputSchema>;

export const achievementIdSchema = z.object({ id: z.uuid() });
export const achievementYearSchema = z.object({
  year: z.coerce.number().int().min(1900).max(9999).optional(),
});

const count = z.number().int().nonnegative();
const yearCount = z.strictObject({ year: z.number().int(), count: z.number().int().positive() });

export const achievementRowSchema = z.strictObject({
  id: z.uuid(),
  category: z.enum(ACHIEVEMENT_CATEGORIES),
  title: z.string(),
  doneOn: z.iso.date(),
  year: z.number().int(),
  description: z.string().nullable(),
  status: z.enum(ACHIEVEMENT_STATUSES),
  reviewComment: z.string().nullable(),
  proofFileId: z.uuid(),
  revision,
});
export type AchievementRow = z.infer<typeof achievementRowSchema>;

export const achievementStaffRowSchema = achievementRowSchema.extend({
  alias: z.string(),
  /** Cursos actuales como residente (puede haber dos itinerarios). */
  courseNames: z.array(z.string()),
  canReview: z.boolean(),
});
export type AchievementStaffRow = z.infer<typeof achievementStaffRowSchema>;

export const myAchievementsSchema = z.strictObject({
  year: z.number().int(),
  years: z.array(z.number().int()),
  returnedOtherYears: z.array(yearCount),
  rows: z.array(achievementRowSchema),
});
export type MyAchievements = z.infer<typeof myAchievementsSchema>;

export const achievementReviewListSchema = z.strictObject({
  year: z.number().int(),
  years: z.array(z.number().int()),
  pendingOtherYears: z.array(yearCount),
  counts: z.strictObject({ all: count, pending: count, validated: count, returned: count }),
  rows: z.array(achievementStaffRowSchema),
});
export type AchievementReviewList = z.infer<typeof achievementReviewListSchema>;

export const achievementSummarySchema = z.strictObject({
  year: z.number().int(),
  pending: count,
  returned: count,
  validated: count,
});
export type AchievementSummary = z.infer<typeof achievementSummarySchema>;
