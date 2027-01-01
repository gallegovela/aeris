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
  SimulationsDisabled: { status: 403, message: "Este módulo no admite simulacros." },
  AttemptClosed: { status: 409, message: "El intento ya está cerrado." },
  NoQuestionsMatch: { status: 422, message: "No hay preguntas con esos filtros." },
  RecipientOutsideItinerary: {
    status: 422,
    message: "Los destinatarios deben ser del itinerario del módulo.",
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
