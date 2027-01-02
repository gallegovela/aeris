// Contratos de los paneles de inicio (RF-DSH-02). Solo cifras: ni personas ni fechas.
import { z } from "zod";

const count = z.number().int().nonnegative();
const byRoleSchema = z.strictObject({ total: count, admin: count, tutor: count, resident: count });

export const hospitalFiguresSchema = z.strictObject({
  activeUsers: z.strictObject({ last7Days: byRoleSchema, last30Days: byRoleSchema }),
  newMembers30Days: count,
  invitations: z.strictObject({ pending: count, pendingOver7Days: count, accepted30Days: count }),
  suspended: count,
  people: z.strictObject({ residents: count, tutors: count, coursesWithoutTutor: count }),
});
export type HospitalFigures = z.infer<typeof hospitalFiguresSchema>;

const course = { courseId: z.uuid(), courseName: z.string(), itineraryName: z.string() };

export const adminDashboardSchema = hospitalFiguresSchema.extend({
  courses: z.array(z.strictObject({ ...course, residents: count, tutors: count })),
});
export type AdminDashboard = z.infer<typeof adminDashboardSchema>;

export const tutorDashboardSchema = z.strictObject({
  courses: z.array(z.strictObject({ ...course, residents: count })),
  activeResidents7Days: count,
  pendingInvitations: count,
  /** Suma de las filas del seguimiento de sus cursos (RF-SEG-11). */
  progress: z.strictObject({ done: count, total: count }),
  residentsAtRisk: count,
});
export type TutorDashboard = z.infer<typeof tutorDashboardSchema>;

/** Lo que sale de la actividad; el avance y la atención los suma el servicio. */
export type TutorActivity = Omit<TutorDashboard, "progress" | "residentsAtRisk">;

export const platformDashboardSchema = z.strictObject({
  hospitals: z.array(
    z.strictObject({
      hospitalId: z.uuid(),
      hospitalName: z.string(),
      figures: hospitalFiguresSchema,
    }),
  ),
  totals: hospitalFiguresSchema,
});
export type PlatformDashboard = z.infer<typeof platformDashboardSchema>;
