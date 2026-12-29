// Errores de dominio y cuerpo de error de la API.
import { z } from "zod";

export const ERRORS = {
  Unauthenticated: { status: 401, message: "Inicia sesión para continuar." },
  ProfileNotActive: { status: 403, message: "Tu perfil no está activo." },
  Forbidden: { status: 403, message: "No tienes permiso para esta acción." },
  NotFound: { status: 404, message: "No encontrado." },
  LastAdmin: { status: 409, message: "El hospital no puede quedarse sin administrador activo." },
  NoActiveHospital: { status: 409, message: "Elige un hospital para continuar." },
  ValidationError: { status: 422, message: "Revisa los datos enviados." },
  RateLimited: { status: 429, message: "Demasiados intentos. Inténtalo más tarde." },
  InvalidToken: { status: 400, message: "El enlace no es válido o ha caducado." },
  NotInvited: { status: 403, message: "No tienes invitación para ese hospital." },
  NotAMember: { status: 403, message: "No perteneces a ese hospital." },
  AliasTaken: { status: 409, message: "Ese alias ya está en uso." },
  AlreadyMember: { status: 409, message: "Ya tienes un perfil o una solicitud en ese hospital." },
  CourseMismatch: {
    status: 422,
    message: "La fecha de incorporación no encaja con el curso de la invitación.",
  },
  EnrollmentConflict: {
    status: 409,
    message: "Esa inscripción no es compatible con las que ya tiene.",
  },
} as const;

export type ErrorCode = keyof typeof ERRORS;

export class DomainError extends Error {
  readonly code: ErrorCode;
  readonly status: (typeof ERRORS)[ErrorCode]["status"];

  constructor(code: ErrorCode) {
    super(code);
    this.name = "DomainError";
    this.code = code;
    this.status = ERRORS[code].status;
  }
}

export const errorResponseSchema: z.ZodType<{ error: string; message: string }> = z.object({
  error: z.string(),
  message: z.string(),
});
