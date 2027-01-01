// Contratos del panel del curso (RF-CUR-10 a 18).
import { z } from "zod";
import { aliasSchema } from "./person.schema.js";

const role = z.enum(["resident", "tutor"]);
const status = z.enum(["active", "suspended"]);

/** La fecha de incorporación es solo del residente. */
const noTutorDate = (body: { role: "resident" | "tutor"; joinDate?: string | undefined }) =>
  body.role === "resident" || body.joinDate === undefined;
const tutorDateError = { path: ["joinDate"] };

export const inviteSchema = z
  .strictObject({
    email: z.email().max(254),
    alias: aliasSchema,
    role,
    joinDate: z.iso.date().optional(),
  })
  .refine(noTutorDate, tutorDateError);
export type Invite = z.infer<typeof inviteSchema>;

export const enrollMemberSchema = z
  .strictObject({
    email: z.email().max(254),
    role,
    joinDate: z.iso.date().optional(),
  })
  .refine(noTutorDate, tutorDateError);
export type EnrollMember = z.infer<typeof enrollMemberSchema>;

export const coursesResponseSchema = z.object({
  courses: z.array(
    z.object({
      id: z.uuid(),
      itineraryId: z.uuid(),
      itineraryName: z.string(),
      name: z.string(),
      position: z.number().int(),
      // Lo que puede escribir quien llama; el navegador no lo deduce (RF-DSH-12).
      inviteRoles: z.array(role),
      canEnroll: z.boolean(),
    }),
  ),
});
export type CoursesResponse = z.infer<typeof coursesResponseSchema>;

export const studentsResponseSchema = z.object({
  students: z.array(
    z.object({
      membershipId: z.uuid(),
      alias: z.string(),
      status,
      // Solo para administradores: al tutor NO se le envían las claves.
      firstName: z.string().nullable().optional(),
      lastName: z.string().nullable().optional(),
      email: z.string().optional(),
    }),
  ),
});
export type StudentsResponse = z.infer<typeof studentsResponseSchema>;

export const invitationsResponseSchema = z.object({
  invitations: z.array(
    z.object({
      id: z.uuid(),
      email: z.string(),
      alias: z.string().nullable(),
      role,
      status: z.enum(["pending", "accepted"]),
      withdrawable: z.boolean(),
    }),
  ),
});
export type InvitationsResponse = z.infer<typeof invitationsResponseSchema>;

export const inviteResultSchema = z.object({
  invitationId: z.uuid(),
  extended: z.boolean(),
  emailSent: z.boolean(),
});
export type InviteResult = z.infer<typeof inviteResultSchema>;

export const enrollResultSchema = z.object({ enrollmentId: z.uuid() });
export type EnrollResult = z.infer<typeof enrollResultSchema>;
