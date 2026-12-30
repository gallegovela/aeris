// Contratos de acceso, sesión y aceptación de invitaciones.
import { z } from "zod";

export const magicLinkRequestSchema = z.object({ email: z.email().max(254) });
export type MagicLinkRequest = z.infer<typeof magicLinkRequestSchema>;

export const redeemRequestSchema = z.object({ token: z.string().min(1).max(200) });
export type RedeemRequest = z.infer<typeof redeemRequestSchema>;

export const switchHospitalRequestSchema = z.object({ hospitalId: z.uuid() });
export type SwitchHospitalRequest = z.infer<typeof switchHospitalRequestSchema>;

/** Estricto: `role`, `course`, `isAdmin`… → 422. */
export const acceptInvitationSchema = z.strictObject({
  hospitalId: z.uuid(),
  // Cuenta caracteres como `char_length`, no unidades UTF-16.
  alias: z
    .string()
    .trim()
    .refine((s) => [...s].length >= 2 && [...s].length <= 30),
  /** Se ignora si la invitación no concede «residente». */
  joinDate: z.iso.date().optional(),
});
export type AcceptInvitation = z.infer<typeof acceptInvitationSchema>;

/** Con el curso ACTUAL, no el guardado. */
export const enrollmentSchema = z.object({
  itineraryId: z.uuid(),
  itineraryName: z.string(),
  courseId: z.uuid(),
  courseName: z.string(),
  role: z.enum(["resident", "tutor"]),
  joinDate: z.string().nullable(),
});
export type EnrollmentView = z.infer<typeof enrollmentSchema>;

export const membershipSchema = z.object({
  id: z.uuid(),
  hospitalId: z.uuid(),
  alias: z.string(),
  isAdmin: z.boolean(),
  status: z.enum(["active", "suspended"]),
  /** Orden: itinerario, posición del curso, rol. */
  enrollments: z.array(enrollmentSchema),
});
export type MembershipView = z.infer<typeof membershipSchema>;

/** Proveedores externos activos, en el orden de los botones. */
export const authProvidersResponseSchema = z.object({
  providers: z.array(z.object({ id: z.string(), label: z.string() })),
});
export type AuthProvidersResponse = z.infer<typeof authProvidersResponseSchema>;

/** Valores de `?error=` al volver a `/acceso` desde un proveedor. */
export const SSO_ERRORS = ["cancelado", "sin_correo", "sin_acceso", "fallo", "limite"] as const;
export type SsoError = (typeof SSO_ERRORS)[number];

export const meResponseSchema = z.object({
  account: z.object({ email: z.string() }),
  /** La del hospital activo, con cualquier estado. */
  membership: membershipSchema.nullable(),
  hospital: z.object({ id: z.uuid(), name: z.string(), slug: z.string() }).nullable(),
  memberships: z.array(
    z.object({
      hospitalId: z.uuid(),
      hospitalName: z.string(),
      isAdmin: z.boolean(),
      status: membershipSchema.shape.status,
    }),
  ),
  /** Activas y sin membresía en ese hospital. */
  invitations: z.array(
    z.object({
      hospitalId: z.uuid(),
      hospitalName: z.string(),
      isAdmin: z.boolean(),
      courses: z.array(enrollmentSchema.omit({ joinDate: true })),
    }),
  ),
  platformRoles: z.array(z.literal("platform_admin")),
});
export type MeResponse = z.infer<typeof meResponseSchema>;
