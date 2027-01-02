// Contratos de «Mi progreso» y «Seguimiento». Solo agregados: ni nombres, ni
// correos, ni práctica privada (RF-SEG-05).
import { z } from "zod";

/** Los mismos valores que `PaceState`. */
export const trackingStateSchema = z.enum([
  "completed",
  "on_track",
  "behind",
  "overdue",
  "no_pace",
]);

const count = z.number().int().nonnegative();
const figures = {
  moduleId: z.uuid(),
  moduleName: z.string(),
  courseName: z.string(),
  startDate: z.string().nullable(),
  dueDate: z.string().nullable(),
  done: count,
  total: count,
  percent: count,
  state: trackingStateSchema,
  missingForPace: count,
  missingToComplete: count,
};

export const progressRowSchema = z.strictObject({ ...figures, itineraryName: z.string() });
export type ProgressRow = z.infer<typeof progressRowSchema>;

export const progressResponseSchema = z.strictObject({ rows: z.array(progressRowSchema) });
export type ProgressResponse = z.infer<typeof progressResponseSchema>;

export const trackingRowSchema = z.strictObject({
  membershipId: z.uuid(),
  alias: z.string(),
  ...figures,
});
export type TrackingRow = z.infer<typeof trackingRowSchema>;

export const trackingResponseSchema = z.strictObject({
  /** Tras filtrar. */
  rows: z.array(trackingRowSchema),
  /** Antes de filtrar, como `residents`. */
  modules: z.array(z.strictObject({ moduleId: z.uuid(), moduleName: z.string() })),
  residents: z.array(z.strictObject({ membershipId: z.uuid(), alias: z.string() })),
});
export type TrackingResponse = z.infer<typeof trackingResponseSchema>;

export const trackingQuerySchema = z.object({
  moduleId: z.uuid().optional(),
  membershipId: z.uuid().optional(),
  onlyBehind: z.enum(["true", "false"]).optional(),
});
export type TrackingQuery = z.infer<typeof trackingQuerySchema>;
