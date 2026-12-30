// Contratos de acceso, sesión y aceptación de invitaciones.
import { z } from "zod";
import { aliasSchema, personNameSchema } from "./person.schema.js";

export const magicLinkRequestSchema = z.object({ email: z.email().max(254) });
export type MagicLinkRequest = z.infer<typeof magicLinkRequestSchema>;

export const redeemRequestSchema = z.object({ token: z.string().min(1).max(200) });
export type RedeemRequest = z.infer<typeof redeemRequestSchema>;

export const switchHospitalRequestSchema = z.object({ hospitalId: z.uuid() });
export type SwitchHospitalRequest = z.infer<typeof switchHospitalRequestSchema>;

/** Estricto: `joinDate`, `role`, `course`, `isAdmin`… → 422. */
export const acceptInvitationSchema = z.strictObject({
  hospitalId: z.uuid(),
  alias: aliasSchema,
  firstName: personNameSchema,
  lastName: personNameSchema,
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
  account: z.object({
    email: z.string(),
    firstName: z.string().nullable(),
    lastName: z.string().nullable(),
  }),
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
      /** El propuesto por quien invita. */
      alias: z.string().nullable(),
      /** Con el curso que tendría hoy al aceptar. */
      courses: z.array(enrollmentSchema.omit({ joinDate: true })),
    }),
  ),
  platformRoles: z.array(z.literal("platform_admin")),
  /** Hospitales activos que puede consultar el rol de plataforma; `[]` sin él. */
  platformHospitals: z.array(z.object({ id: z.uuid(), name: z.string(), slug: z.string() })),
});
export type MeResponse = z.infer<typeof meResponseSchema>;
