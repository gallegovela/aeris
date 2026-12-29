// Errores de dominio y cuerpo de error de la API.
import { z } from "zod";

export const ERRORS = {
  Unauthenticated: { status: 401, message: "Inicia sesión para continuar." },
  ProfileNotActive: { status: 403, message: "Tu perfil aún no está activo." },
  Forbidden: { status: 403, message: "No tienes permiso para esta acción." },
  NotFound: { status: 404, message: "No encontrado." },
  LastAdmin: { status: 409, message: "El hospital no puede quedarse sin administrador activo." },
  NoActiveHospital: { status: 409, message: "Elige un hospital para continuar." },
  ValidationError: { status: 422, message: "Revisa los datos enviados." },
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
