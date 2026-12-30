// Datos de una persona: alias, nombre y apellidos (RF-PER-04 y 08).
import { z } from "zod";
import type { MeResponse } from "./auth.schema.js";

/** Cuenta caracteres como `char_length`, no unidades UTF-16. */
const text = (min: number, max: number) =>
  z
    .string()
    .trim()
    .refine((s) => [...s].length >= min && [...s].length <= max);

export const aliasSchema = text(2, 30);
export const personNameSchema = text(1, 80);

export const profileUpdateSchema = z.strictObject({
  firstName: personNameSchema,
  lastName: personNameSchema,
  alias: aliasSchema.optional(),
});
export type ProfileUpdate = z.infer<typeof profileUpdateSchema>;

/**
 * `null` si la cuenta tiene nombre y apellidos. Si falta alguno: `accept` si hay
 * invitaciones y ninguna membresía está activa; `complete` en otro caso.
 */
export function pendingProfileStep(me: MeResponse): "accept" | "complete" | null {
  if (me.account.firstName && me.account.lastName) return null;
  const active = me.memberships.some((m) => m.status === "active");
  return me.invitations.length > 0 && !active ? "accept" : "complete";
}
