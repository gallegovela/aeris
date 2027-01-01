import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  date,
  foreignKey,
  index,
  integer,
  jsonb,
  pgTable,
  type PgTableExtraConfigValue,
  primaryKey,
  smallint,
  text,
  timestamp,
  unique,
  uuid,
} from "drizzle-orm/pg-core";
import { file, hospital, membership } from "./core.js";
import { course, itinerary } from "./courses.js";

const instant = (name: string) => timestamp(name, { withTimezone: true });
const createdAt = () => instant("created_at").notNull().defaultNow();

// `module` es un nombre reservado en algunos entornos de JavaScript.
export const studyModule = pgTable(
  "module",
  {
    id: uuid("id").primaryKey(),
    hospitalId: uuid("hospital_id").notNull(),
    name: text("name").notNull(),
    cover: smallint("cover").notNull(),
    description: text("description").notNull().default(""),
    syllabus: text("syllabus").notNull().default(""),
    startDate: date("start_date"),
    dueDate: date("due_date"),
    mandatory: boolean("mandatory").notNull().default(false),
    simulationsAllowed: boolean("simulations_allowed").notNull().default(false),
    published: boolean("published").notNull().default(false),
    pilotNotice: boolean("pilot_notice").notNull().default(false),
    createdAt: createdAt(),
    retiredAt: instant("retired_at"),
    itineraryId: uuid("itinerary_id").notNull(),
  },
  (t) => [
    foreignKey({
      name: "module_itinerary_id_fk",
      columns: [t.hospitalId, t.itineraryId],
      foreignColumns: [itinerary.hospitalId, itinerary.id],
    }),
    unique("module_hospital_id_id_uq").on(t.hospitalId, t.id),
    unique("module_hospital_id_itinerary_id_id_uq").on(t.hospitalId, t.itineraryId, t.id),
    check("module_name_ck", sql`char_length(${t.name}) between 1 and 90`),
    check("module_cover_ck", sql`${t.cover} between 1 and 6`),
    check("module_description_ck", sql`char_length(${t.description}) <= 1500`),
    check("module_syllabus_ck", sql`char_length(${t.syllabus}) <= 15000`),
    check("module_dates_ck", sql`${t.dueDate} >= ${t.startDate}`),
    foreignKey({
      name: "module_hospital_id_fk",
      columns: [t.hospitalId],
      foreignColumns: [hospital.id],
    }),
  ],
);

export const moduleCourse = pgTable(
  "module_course",
  {
    hospitalId: uuid("hospital_id").notNull(),
    moduleId: uuid("module_id").notNull(),
    itineraryId: uuid("itinerary_id").notNull(),
    courseId: uuid("course_id").notNull(),
  },
  (t) => [
    primaryKey({ name: "module_course_pk", columns: [t.moduleId, t.courseId] }),
    foreignKey({
      name: "module_course_hospital_id_fk",
      columns: [t.hospitalId],
      foreignColumns: [hospital.id],
    }),
    // Con `itinerary_id` en las dos: el destinatario es del itinerario del módulo.
    foreignKey({
      name: "module_course_module_id_fk",
      columns: [t.hospitalId, t.itineraryId, t.moduleId],
      foreignColumns: [studyModule.hospitalId, studyModule.itineraryId, studyModule.id],
    }),
    foreignKey({
      name: "module_course_course_id_fk",
      columns: [t.hospitalId, t.itineraryId, t.courseId],
      foreignColumns: [course.hospitalId, course.itineraryId, course.id],
    }),
  ],
);

export const moduleResident = pgTable(
  "module_resident",
  {
    hospitalId: uuid("hospital_id").notNull(),
    moduleId: uuid("module_id").notNull(),
    membershipId: uuid("membership_id").notNull(),
  },
  (t) => [
    primaryKey({ name: "module_resident_pk", columns: [t.moduleId, t.membershipId] }),
    foreignKey({
      name: "module_resident_hospital_id_fk",
      columns: [t.hospitalId],
      foreignColumns: [hospital.id],
    }),
    foreignKey({
      name: "module_resident_module_id_fk",
      columns: [t.hospitalId, t.moduleId],
      foreignColumns: [studyModule.hospitalId, studyModule.id],
    }),
    foreignKey({
      name: "module_resident_membership_id_fk",
      columns: [t.hospitalId, t.membershipId],
      foreignColumns: [membership.hospitalId, membership.id],
    }),
  ],
);

export const moduleLink = pgTable(
  "module_link",
  {
    id: uuid("id").primaryKey(),
    hospitalId: uuid("hospital_id").notNull(),
    moduleId: uuid("module_id").notNull(),
    kind: text("kind").notNull(),
    position: integer("position").notNull(),
    title: text("title").notNull(),
    source: text("source"),
    url: text("url").notNull(),
  },
  (t) => [
    check("module_link_kind_ck", sql`${t.kind} in ('activity', 'bibliography')`),
    check("module_link_url_ck", sql`${t.url} ~ '^https://'`),
    unique("module_link_module_id_kind_position_uq").on(t.moduleId, t.kind, t.position),
    foreignKey({
      name: "module_link_hospital_id_fk",
      columns: [t.hospitalId],
      foreignColumns: [hospital.id],
    }),
    foreignKey({
      name: "module_link_module_id_fk",
      columns: [t.hospitalId, t.moduleId],
      foreignColumns: [studyModule.hospitalId, studyModule.id],
    }),
  ],
);

export const question = pgTable(
  "question",
  {
    id: uuid("id").primaryKey(),
    hospitalId: uuid("hospital_id").notNull(),
    moduleId: uuid("module_id").notNull(),
    position: integer("position").notNull(),
    topic: text("topic").notNull(),
    currentVersionId: uuid("current_version_id"),
    createdAt: createdAt(),
    retiredAt: instant("retired_at"),
  },
  // El tipo de retorno explícito rompe la inferencia circular con la versión.
  (t): PgTableExtraConfigValue[] => [
    unique("question_hospital_id_id_uq").on(t.hospitalId, t.id),
    unique("question_hospital_id_module_id_position_uq").on(t.hospitalId, t.moduleId, t.position),
    check("question_position_ck", sql`${t.position} > 0`),
    index("question_hospital_id_module_id_idx")
      .on(t.hospitalId, t.moduleId)
      .where(sql`${t.retiredAt} is null`),
    foreignKey({
      name: "question_hospital_id_fk",
      columns: [t.hospitalId],
      foreignColumns: [hospital.id],
    }),
    foreignKey({
      name: "question_module_id_fk",
      columns: [t.hospitalId, t.moduleId],
      foreignColumns: [studyModule.hospitalId, studyModule.id],
    }),
    foreignKey({
      name: "question_current_version_id_fk",
      columns: [t.hospitalId, t.id, t.currentVersionId],
      foreignColumns: [questionVersion.hospitalId, questionVersion.questionId, questionVersion.id],
    }),
  ],
);

export const questionVersion = pgTable(
  "question_version",
  {
    id: uuid("id").primaryKey(),
    hospitalId: uuid("hospital_id").notNull(),
    questionId: uuid("question_id").notNull(),
    version: integer("version").notNull(),
    stem: text("stem").notNull(),
    options: jsonb("options").$type<string[]>().notNull(),
    correct: text("correct").notNull(),
    explanation: text("explanation").notNull(),
    reference: text("reference"),
    sourceUrl: text("source_url"),
    imageFileId: uuid("image_file_id"),
    imageUrl: text("image_url"),
    createdAt: createdAt(),
  },
  (t): PgTableExtraConfigValue[] => [
    unique("question_version_question_id_version_uq").on(t.questionId, t.version),
    unique("question_version_hospital_id_question_id_id_uq").on(t.hospitalId, t.questionId, t.id),
    check("question_version_version_ck", sql`${t.version} > 0`),
    check("question_version_options_ck", sql`jsonb_array_length(${t.options}) between 2 and 6`),
    check(
      "question_version_correct_ck",
      sql`${t.correct} in ('A', 'B', 'C', 'D', 'E', 'F') and ascii(${t.correct}) - ascii('A') < jsonb_array_length(${t.options})`,
    ),
    check("question_version_source_url_ck", sql`${t.sourceUrl} ~ '^https://'`),
    check("question_version_image_url_ck", sql`${t.imageUrl} ~ '^https://'`),
    check("question_version_image_ck", sql`${t.imageFileId} is null or ${t.imageUrl} is null`),
    foreignKey({
      name: "question_version_hospital_id_fk",
      columns: [t.hospitalId],
      foreignColumns: [hospital.id],
    }),
    foreignKey({
      name: "question_version_question_id_fk",
      columns: [t.hospitalId, t.questionId],
      foreignColumns: [question.hospitalId, question.id],
    }),
    foreignKey({
      name: "question_version_image_file_id_fk",
      columns: [t.hospitalId, t.imageFileId],
      foreignColumns: [file.hospitalId, file.id],
    }),
  ],
);

export const clinicalCase = pgTable(
  "clinical_case",
  {
    id: uuid("id").primaryKey(),
    hospitalId: uuid("hospital_id").notNull(),
    moduleId: uuid("module_id").notNull(),
    currentVersionId: uuid("current_version_id"),
    /** Publicar no crea versión: el estado es del caso. */
    published: boolean("published").notNull().default(false),
    createdAt: createdAt(),
    retiredAt: instant("retired_at"),
  },
  (t): PgTableExtraConfigValue[] => [
    unique("clinical_case_hospital_id_id_uq").on(t.hospitalId, t.id),
    foreignKey({
      name: "clinical_case_hospital_id_fk",
      columns: [t.hospitalId],
      foreignColumns: [hospital.id],
    }),
    foreignKey({
      name: "clinical_case_module_id_fk",
      columns: [t.hospitalId, t.moduleId],
      foreignColumns: [studyModule.hospitalId, studyModule.id],
    }),
    foreignKey({
      name: "clinical_case_current_version_id_fk",
      columns: [t.hospitalId, t.id, t.currentVersionId],
      foreignColumns: [
        clinicalCaseVersion.hospitalId,
        clinicalCaseVersion.caseId,
        clinicalCaseVersion.id,
      ],
    }),
  ],
);

export const clinicalCaseVersion = pgTable(
  "clinical_case_version",
  {
    id: uuid("id").primaryKey(),
    hospitalId: uuid("hospital_id").notNull(),
    caseId: uuid("case_id").notNull(),
    version: integer("version").notNull(),
    title: text("title").notNull(),
    body: text("body").notNull(),
    options: jsonb("options").$type<string[]>().notNull(),
    referenceOption: text("reference_option").notNull(),
    explanation: text("explanation").notNull(),
    imageFileId: uuid("image_file_id"),
    createdAt: createdAt(),
  },
  (t): PgTableExtraConfigValue[] => [
    unique("clinical_case_version_case_id_version_uq").on(t.caseId, t.version),
    unique("clinical_case_version_hospital_id_case_id_id_uq").on(t.hospitalId, t.caseId, t.id),
    unique("clinical_case_version_hospital_id_id_uq").on(t.hospitalId, t.id),
    check("clinical_case_version_title_ck", sql`char_length(${t.title}) <= 160`),
    check(
      "clinical_case_version_options_ck",
      sql`jsonb_array_length(${t.options}) between 2 and 6`,
    ),
    check(
      "clinical_case_version_reference_option_ck",
      sql`${t.referenceOption} in ('A', 'B', 'C', 'D', 'E', 'F') and ascii(${t.referenceOption}) - ascii('A') < jsonb_array_length(${t.options})`,
    ),
    foreignKey({
      name: "clinical_case_version_hospital_id_fk",
      columns: [t.hospitalId],
      foreignColumns: [hospital.id],
    }),
    foreignKey({
      name: "clinical_case_version_case_id_fk",
      columns: [t.hospitalId, t.caseId],
      foreignColumns: [clinicalCase.hospitalId, clinicalCase.id],
    }),
    foreignKey({
      name: "clinical_case_version_image_file_id_fk",
      columns: [t.hospitalId, t.imageFileId],
      foreignColumns: [file.hospitalId, file.id],
    }),
  ],
);
