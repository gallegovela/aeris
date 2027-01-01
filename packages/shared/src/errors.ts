// Errores de dominio y cuerpo de error de la API.
import { z } from "zod";

export const ERRORS = {
  Unauthenticated: { status: 401, message: "Inicia sesión para continuar." },
  ProfileNotActive: { status: 403, message: "Tu perfil no está activo." },
  Forbidden: { status: 403, message: "No tienes permiso para esta acción." },
  NotFound: { status: 404, message: "No encontrado." },
  LastAdmin: { status: 409, message: "El hospital no puede quedarse sin administrador activo." },
  NoActiveHospital: { status: 409, message: "Elige un hospital para continuar." },
  TooLarge: { status: 413, message: "El fichero supera el tamaño máximo." },
  UnsupportedType: {
    status: 415,
    message: "Formato no admitido. No se aceptan imágenes DICOM.",
  },
  FileEncryptionUnavailable: {
    status: 503,
    message:
      "Ahora mismo no se pueden guardar ni abrir justificantes. Avisa a la administración del campus.",
  },
  ValidationError: { status: 422, message: "Revisa los datos enviados." },
  RateLimited: { status: 429, message: "Demasiados intentos. Inténtalo más tarde." },
  InvalidToken: { status: 400, message: "El enlace no es válido o ha caducado." },
  NotInvited: { status: 403, message: "No tienes invitación para ese hospital." },
  NotAMember: { status: 403, message: "No perteneces a ese hospital." },
  AliasTaken: { status: 409, message: "Ese alias ya está en uso." },
  AlreadyMember: { status: 409, message: "Ya tienes un perfil en ese hospital." },
  MemberExists: {
    status: 409,
    message: "Esa persona ya es miembro del hospital. Inscríbela directamente en el curso.",
  },
  MemberNeedsAdmin: {
    status: 409,
    message: "Esa persona ya es miembro del hospital. Pide al administrador que la inscriba.",
  },
  MemberSuspended: { status: 409, message: "Esa persona está suspendida en el hospital." },
  InvitationExists: {
    status: 409,
    message: "Ese correo ya tiene una invitación pendiente. Pide al administrador que añada el curso.",
  },
  CourseMismatch: {
    status: 422,
    message: "La fecha de incorporación no encaja con ese curso.",
  },
  EnrollmentConflict: {
    status: 409,
    message: "Esa inscripción no es compatible con las que ya tiene.",
  },
  NoQuestions: { status: 422, message: "Para publicar hace falta al menos una pregunta." },
  NoRecipients: { status: 422, message: "Para publicar hace falta al menos un destinatario." },
  LastPublishedQuestion: {
    status: 422,
    message:
      "Un módulo publicado no puede quedarse sin preguntas. Despublícalo antes de eliminar la última.",
  },
  CsvEncoding: { status: 422, message: "El fichero debe estar en UTF-8." },
  CsvInvalid: {
    status: 422,
    message: "No se puede leer el CSV. Conserva la cabecera de la plantilla y revisa las comillas.",
  },
  CsvTooLarge: { status: 413, message: "El CSV supera 2 MB." },
  QuestionChanged: {
    status: 409,
    message: "La pregunta ha cambiado. Revísala y vuelve a responder.",
  },
  AlreadyDecided: { status: 409, message: "Ya has resuelto esta versión del caso." },
  CaseChanged: { status: 409, message: "El caso ha cambiado. Revísalo antes de decidir." },
  RecipientOutsideItinerary: {
    status: 422,
    message: "Los destinatarios deben ser del itinerario del módulo.",
  },
  FutureDate: { status: 422, message: "La fecha de realización no puede ser posterior a hoy." },
  CommentRequired: { status: 422, message: "Indica el motivo de la devolución." },
  ProofAlreadyUsed: {
    status: 409,
    message: "Ese justificante ya está en otro logro. Adjunta el fichero de nuevo.",
  },
  NotEditable: { status: 409, message: "Este logro ya no se puede modificar." },
  AlreadyReviewed: { status: 409, message: "Este logro ya está validado." },
  AchievementChanged: { status: 409, message: "El logro ha cambiado. Revísalo antes de decidir." },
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
