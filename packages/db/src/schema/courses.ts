// Itinerarios, cursos e inscripciones (RF-CUR-01 y 02).
import { sql } from "drizzle-orm";
import {
  check,
  date,
  foreignKey,
  pgTable,
  primaryKey,
  smallint,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { hospital, invitation, membership } from "./core.js";

const createdAt = () => timestamp("created_at", { withTimezone: true }).notNull().defaultNow();

export const itinerary = pgTable(
  "itinerary",
  {
    id: uuid("id").primaryKey(),
    hospitalId: uuid("hospital_id").notNull(),
    name: text("name").notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    unique("itinerary_hospital_id_id_uq").on(t.hospitalId, t.id),
    uniqueIndex("itinerary_hospital_id_name_uq").on(t.hospitalId, sql`lower(${t.name})`),
    foreignKey({
      name: "itinerary_hospital_id_fk",
      columns: [t.hospitalId],
      foreignColumns: [hospital.id],
    }),
  ],
);

export const course = pgTable(
  "course",
  {
    id: uuid("id").primaryKey(),
    hospitalId: uuid("hospital_id").notNull(),
    itineraryId: uuid("itinerary_id").notNull(),
    position: smallint("position").notNull(),
    name: text("name").notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    unique("course_hospital_id_id_uq").on(t.hospitalId, t.id),
    unique("course_hospital_id_itinerary_id_id_uq").on(t.hospitalId, t.itineraryId, t.id),
    unique("course_itinerary_id_position_uq").on(t.itineraryId, t.position),
    check("course_position_ck", sql`${t.position} > 0`),
    foreignKey({
      name: "course_hospital_id_fk",
      columns: [t.hospitalId],
      foreignColumns: [hospital.id],
    }),
    foreignKey({
      name: "course_itinerary_id_fk",
      columns: [t.hospitalId, t.itineraryId],
      foreignColumns: [itinerary.hospitalId, itinerary.id],
    }),
  ],
);

export const enrollment = pgTable(
  "enrollment",
  {
    id: uuid("id").primaryKey(),
    hospitalId: uuid("hospital_id").notNull(),
    membershipId: uuid("membership_id").notNull(),
    itineraryId: uuid("itinerary_id").notNull(),
    /** El curso en la fecha de incorporación, no el actual. */
    courseId: uuid("course_id").notNull(),
    role: text("role").notNull(),
    joinDate: date("join_date"),
    createdAt: createdAt(),
  },
  (t) => [
    check("enrollment_role_ck", sql`${t.role} in ('resident', 'tutor')`),
    check("enrollment_join_date_ck", sql`${t.joinDate} is null or ${t.role} = 'resident'`),
    uniqueIndex("enrollment_resident_uq")
      .on(t.membershipId, t.itineraryId)
      .where(sql`${t.role} = 'resident'`),
    uniqueIndex("enrollment_tutor_uq")
      .on(t.membershipId, t.courseId)
      .where(sql`${t.role} = 'tutor'`),
    foreignKey({
      name: "enrollment_hospital_id_fk",
      columns: [t.hospitalId],
      foreignColumns: [hospital.id],
    }),
    foreignKey({
      name: "enrollment_membership_id_fk",
      columns: [t.hospitalId, t.membershipId],
      foreignColumns: [membership.hospitalId, membership.id],
    }),
    foreignKey({
      name: "enrollment_course_id_fk",
      columns: [t.hospitalId, t.itineraryId, t.courseId],
      foreignColumns: [course.hospitalId, course.itineraryId, course.id],
    }),
  ],
);

export const invitationCourse = pgTable(
  "invitation_course",
  {
    hospitalId: uuid("hospital_id").notNull(),
    invitationId: uuid("invitation_id").notNull(),
    itineraryId: uuid("itinerary_id").notNull(),
    courseId: uuid("course_id").notNull(),
    role: text("role").notNull(),
    /** Día (en Madrid) en que `courseId` era el curso concedido. */
    grantedOn: date("granted_on")
      .notNull()
      .default(sql`(now() at time zone 'Europe/Madrid')::date`),
  },
  (t) => [
    // Con `role`: tras un aniversario, residente y tutor pueden coincidir en curso.
    primaryKey({ name: "invitation_course_pk", columns: [t.invitationId, t.courseId, t.role] }),
    check("invitation_course_role_ck", sql`${t.role} in ('resident', 'tutor')`),
    uniqueIndex("invitation_course_resident_uq")
      .on(t.invitationId, t.itineraryId)
      .where(sql`${t.role} = 'resident'`),
    foreignKey({
      name: "invitation_course_hospital_id_fk",
      columns: [t.hospitalId],
      foreignColumns: [hospital.id],
    }),
    foreignKey({
      name: "invitation_course_invitation_id_fk",
      columns: [t.hospitalId, t.invitationId],
      foreignColumns: [invitation.hospitalId, invitation.id],
    }),
    foreignKey({
      name: "invitation_course_course_id_fk",
      columns: [t.hospitalId, t.itineraryId, t.courseId],
      foreignColumns: [course.hospitalId, course.itineraryId, course.id],
    }),
  ],
);
