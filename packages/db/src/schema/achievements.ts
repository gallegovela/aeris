import { sql } from "drizzle-orm";
import {
  check,
  date,
  foreignKey,
  index,
  jsonb,
  numeric,
  pgTable,
  primaryKey,
  smallint,
  text,
  timestamp,
  integer,
  unique,
  uuid,
} from "drizzle-orm/pg-core";
import { file, hospital, membership } from "./core.js";
import { itinerary } from "./courses.js";

const instant = (name: string) => timestamp(name, { withTimezone: true });

export const achievement = pgTable(
  "achievement",
  {
    id: uuid("id").primaryKey(),
    hospitalId: uuid("hospital_id").notNull(),
    membershipId: uuid("membership_id").notNull(),
    category: text("category").notNull(),
    title: text("title").notNull(),
    doneOn: date("done_on").notNull(),
    description: text("description"),
    fileId: uuid("file_id").notNull(),
    status: text("status").notNull().default("pending"),
    reviewComment: text("review_comment"),
    reviewedBy: uuid("reviewed_by"),
    reviewedAt: instant("reviewed_at"),
    createdAt: instant("created_at").notNull().defaultNow(),
    /** Sube en cada edición y revisión: nadie revisa lo que no vio. */
    revision: integer("revision").notNull().default(1),
  },
  (t) => [
    unique("achievement_hospital_id_file_id_uq").on(t.hospitalId, t.fileId),
    check(
      "achievement_category_ck",
      sql`${t.category} in ('publication', 'research', 'congress', 'course', 'clinical_session', 'other')`,
    ),
    check("achievement_status_ck", sql`${t.status} in ('pending', 'validated', 'returned')`),
    index("achievement_hospital_id_membership_id_done_on_idx").on(
      t.hospitalId,
      t.membershipId,
      t.doneOn,
    ),
    index("achievement_hospital_id_status_done_on_idx").on(t.hospitalId, t.status, t.doneOn),
    foreignKey({
      name: "achievement_hospital_id_fk",
      columns: [t.hospitalId],
      foreignColumns: [hospital.id],
    }),
    foreignKey({
      name: "achievement_membership_id_fk",
      columns: [t.hospitalId, t.membershipId],
      foreignColumns: [membership.hospitalId, membership.id],
    }),
    foreignKey({
      name: "achievement_reviewed_by_fk",
      columns: [t.hospitalId, t.reviewedBy],
      foreignColumns: [membership.hospitalId, membership.id],
    }),
    foreignKey({
      name: "achievement_file_id_fk",
      columns: [t.hospitalId, t.fileId],
      foreignColumns: [file.hospitalId, file.id],
    }),
  ],
);

export const rubric = pgTable(
  "rubric",
  {
    hospitalId: uuid("hospital_id").notNull(),
    year: smallint("year").notNull(),
    studyPoints: numeric("study_points").notNull(),
    weights: jsonb("weights").$type<Record<string, number>>().notNull(),
    itineraryId: uuid("itinerary_id").notNull(),
  },
  (t) => [
    primaryKey({ name: "rubric_pk", columns: [t.hospitalId, t.itineraryId, t.year] }),
    foreignKey({
      name: "rubric_itinerary_id_fk",
      columns: [t.hospitalId, t.itineraryId],
      foreignColumns: [itinerary.hospitalId, itinerary.id],
    }),
    foreignKey({
      name: "rubric_hospital_id_fk",
      columns: [t.hospitalId],
      foreignColumns: [hospital.id],
    }),
  ],
);
