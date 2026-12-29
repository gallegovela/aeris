// Itinerarios, cursos e inscripciones. Todo filtrado por `hospital_id`.
import {
  DEFAULT_ITINERARY,
  DomainError,
  enrollmentConflict,
  type EnrollmentRole,
  resolveEnrollments,
} from "@aeris/shared";
import { and, asc, eq } from "drizzle-orm";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import type { Tx } from "./hospitals.js";
import { uuidv7 } from "./id.js";
import { membership } from "./schema/core.js";
import { course, enrollment, itinerary } from "./schema/courses.js";

type Db = NodePgDatabase | Tx;

export interface CourseRecord {
  id: string;
  itineraryId: string;
  itineraryName: string;
  position: number;
  name: string;
}

export interface EnrollmentRecord {
  id: string;
  itineraryId: string;
  /** El GUARDADO, no el actual. */
  courseId: string;
  role: EnrollmentRole;
  joinDate: string | null;
}

/** El itinerario con el que nace todo hospital; `courseIds` va de R1 a R5. */
export async function insertDefaultItinerary(
  tx: Tx,
  hospitalId: string,
): Promise<{ itineraryId: string; courseIds: string[] }> {
  const itineraryId = uuidv7();
  await tx
    .insert(itinerary)
    .values({ id: itineraryId, hospitalId, name: DEFAULT_ITINERARY.name });

  const courses = DEFAULT_ITINERARY.courses.map((name, index) => ({
    id: uuidv7(),
    hospitalId,
    itineraryId,
    position: index + 1,
    name,
  }));
  await tx.insert(course).values(courses);
  return { itineraryId, courseIds: courses.map((c) => c.id) };
}

/** Orden: itinerario y posición. */
export async function findCourses(db: Db, hospitalId: string): Promise<CourseRecord[]> {
  return db
    .select({
      id: course.id,
      itineraryId: course.itineraryId,
      itineraryName: itinerary.name,
      position: course.position,
      name: course.name,
    })
    .from(course)
    .innerJoin(
      itinerary,
      and(eq(itinerary.hospitalId, course.hospitalId), eq(itinerary.id, course.itineraryId)),
    )
    .where(eq(course.hospitalId, hospitalId))
    .orderBy(asc(itinerary.createdAt), asc(itinerary.id), asc(course.position));
}

export async function findEnrollments(
  db: Db,
  hospitalId: string,
  membershipId: string,
): Promise<EnrollmentRecord[]> {
  const rows = await db
    .select({
      id: enrollment.id,
      itineraryId: enrollment.itineraryId,
      courseId: enrollment.courseId,
      role: enrollment.role,
      joinDate: enrollment.joinDate,
    })
    .from(enrollment)
    .where(
      and(eq(enrollment.hospitalId, hospitalId), eq(enrollment.membershipId, membershipId)),
    );
  // Los valores de `role` los garantiza la restricción de la tabla.
  return rows as EnrollmentRecord[];
}

/** Inscribe a un miembro comprobando las incompatibilidades (Q30, Q34). */
export async function addEnrollment(
  tx: Tx,
  input: {
    hospitalId: string;
    membershipId: string;
    courseId: string;
    role: EnrollmentRole;
    joinDate: string | null;
  },
  today: string,
): Promise<string> {
  // Serializa las altas de la misma persona.
  const [member] = await tx
    .select({ isAdmin: membership.isAdmin })
    .from(membership)
    .where(
      and(eq(membership.hospitalId, input.hospitalId), eq(membership.id, input.membershipId)),
    )
    .for("update");
  if (!member) throw new DomainError("NotFound");

  const courses = await findCourses(tx, input.hospitalId);
  const target = courses.find((c) => c.id === input.courseId);
  if (!target) throw new DomainError("NotFound");

  const stored = await findEnrollments(tx, input.hospitalId, input.membershipId);
  const [candidate] = resolveEnrollments([input], courses, today);
  if (
    !candidate ||
    enrollmentConflict(member.isAdmin, resolveEnrollments(stored, courses, today), candidate)
  ) {
    throw new DomainError("EnrollmentConflict");
  }

  const id = uuidv7();
  await tx.insert(enrollment).values({ ...input, id, itineraryId: target.itineraryId });
  return id;
}
