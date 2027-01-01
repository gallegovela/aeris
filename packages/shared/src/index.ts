import { z } from "zod";

export * from "./achievements.js";
export * from "./achievements.schema.js";
export * from "./auth.schema.js";
export * from "./cases.schema.js";
export * from "./course.js";
export * from "./courses.schema.js";
export * from "./dashboard.js";
export * from "./dashboard.schema.js";
export * from "./dates.js";
export * from "./enrollment.js";
export * from "./errors.js";
export * from "./files.schema.js";
export * from "./grading.js";
export * from "./library.schema.js";
export * from "./modules.js";
export * from "./modules.schema.js";
export * from "./pace.js";
export * from "./permissions.js";
export * from "./person.schema.js";
export * from "./practice.schema.js";
export * from "./questions.schema.js";
export * from "./ranking.js";
export * from "./study.js";

export const APP_NAME = "AERIS" as const;

export const healthResponseSchema = z.object({
  status: z.enum(["ok", "degraded"]),
  db: z.enum(["up", "down"]),
  storage: z.enum(["up", "down"]),
});

export type HealthResponse = z.infer<typeof healthResponseSchema>;
