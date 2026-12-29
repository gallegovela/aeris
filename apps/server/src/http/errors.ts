import { isMinAdminViolation } from "@aeris/db";
import { DomainError, type ErrorCode, ERRORS } from "@aeris/shared";
import type { Context } from "hono";
import { HTTPException } from "hono/http-exception";
import { logger } from "../logger.js";

export function errorResponse(c: Context, code: ErrorCode) {
  const { status, message } = ERRORS[code];
  return c.json({ error: code, message }, status);
}

export function handleError(error: Error, c: Context): Response {
  if (error instanceof DomainError) return errorResponse(c, error.code);
  // Segunda barrera: el disparador salta al confirmar la transacción.
  if (isMinAdminViolation(error)) return errorResponse(c, "LastAdmin");
  if (error instanceof HTTPException) {
    return c.json({ error: "BadRequest", message: "Petición no válida." }, error.status);
  }
  // Solo nombre y ruta: el mensaje puede llevar datos personales.
  logger.error({ error: error.name, path: c.req.path });
  return c.json({ error: "InternalError" }, 500);
}
