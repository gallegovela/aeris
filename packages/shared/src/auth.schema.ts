// Contratos de acceso, sesión y solicitud de perfil.
import { z } from "zod";

export const magicLinkRequestSchema = z.object({ email: z.email().max(254) });
export type MagicLinkRequest = z.infer<typeof magicLinkRequestSchema>;

export const redeemRequestSchema = z.object({ token: z.string().min(1).max(200) });
export type RedeemRequest = z.infer<typeof redeemRequestSchema>;

export const switchHospitalRequestSchema = z.object({ hospitalId: z.uuid() });
export type SwitchHospitalRequest = z.infer<typeof switchHospitalRequestSchema>;

/** `tutor`: `course` y `joinDate` se ignoran y se guardan nulos. */
export const membershipRequestSchema = z
  .object({
    hospitalId: z.uuid(),
    // Cuenta caracteres como `char_length`, no unidades UTF-16.
    alias: z
      .string()
      .trim()
      .refine((s) => [...s].length >= 2 && [...s].length <= 30),
    role: z.enum(["resident", "tutor"]),
    course: z.number().int().min(1).max(5).optional(),
    joinDate: z.iso.date().optional(),
  })
  .refine((v) => v.role !== "resident" || v.course !== undefined, { path: ["course"] });
export type MembershipRequest = z.infer<typeof membershipRequestSchema>;

export const membershipSchema = z.object({
  id: z.uuid(),
  hospitalId: z.uuid(),
  alias: z.string(),
  role: z.enum(["resident", "tutor", "admin"]),
  status: z.enum(["pending", "active", "rejected", "suspended"]),
  /** Curso actual, no el guardado. */
  course: z.number().int().nullable(),
  joinDate: z.string().nullable(),
});
export type MembershipView = z.infer<typeof membershipSchema>;

export const meResponseSchema = z.object({
  account: z.object({ email: z.string() }),
  /** La del hospital activo, con cualquier estado. */
  membership: membershipSchema.nullable(),
  hospital: z.object({ id: z.uuid(), name: z.string(), slug: z.string() }).nullable(),
  memberships: z.array(
    z.object({
      hospitalId: z.uuid(),
      hospitalName: z.string(),
      role: membershipSchema.shape.role,
      status: membershipSchema.shape.status,
    }),
  ),
  /** Con invitación activa y sin membresía, o rechazada. */
  requestable: z.array(z.object({ hospitalId: z.uuid(), hospitalName: z.string() })),
  platformRoles: z.array(z.literal("platform_admin")),
});
export type MeResponse = z.infer<typeof meResponseSchema>;
