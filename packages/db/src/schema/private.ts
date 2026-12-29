// Datos privados de práctica (CA-PLAT-04): este fichero NO se exporta desde
// `@aeris/db`; solo lo importarán los repositorios privados.
import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  foreignKey,
  index,
  integer,
  jsonb,
  numeric,
  pgTable,
  primaryKey,
  text,
  timestamp,
  unique,
  uuid,
} from "drizzle-orm/pg-core";
import { clinicalCaseVersion, question, questionVersion, studyModule } from "./content.js";
import { hospital, membership } from "./core.js";
import { questionConfirmation } from "./practice.js";

const instant = (name: string) => timestamp(name, { withTimezone: true });

export const questionAnswer = pgTable(
  "question_answer",
  {
    confirmationId: uuid("confirmation_id").primaryKey(),
    hospitalId: uuid("hospital_id").notNull(),
    membershipId: uuid("membership_id").notNull(),
    selected: text("selected").notNull(),
    isCorrect: boolean("is_correct").notNull(),
  },
  (t) => [
    check("question_answer_selected_ck", sql`${t.selected} in ('A', 'B', 'C', 'D', 'E', 'F')`),
    foreignKey({
      name: "question_answer_hospital_id_fk",
      columns: [t.hospitalId],
      foreignColumns: [hospital.id],
    }),
    foreignKey({
      name: "question_answer_confirmation_id_fk",
      columns: [t.hospitalId, t.membershipId, t.confirmationId],
      foreignColumns: [
        questionConfirmation.hospitalId,
        questionConfirmation.membershipId,
        questionConfirmation.id,
      ],
    }),
  ],
);

export const questionMark = pgTable(
  "question_mark",
  {
    hospitalId: uuid("hospital_id").notNull(),
    membershipId: uuid("membership_id").notNull(),
    questionId: uuid("question_id").notNull(),
    favorite: boolean("favorite").notNull(),
    doubtful: boolean("doubtful").notNull(),
  },
  (t) => [
    primaryKey({ name: "question_mark_pk", columns: [t.membershipId, t.questionId] }),
    foreignKey({
      name: "question_mark_hospital_id_fk",
      columns: [t.hospitalId],
      foreignColumns: [hospital.id],
    }),
    foreignKey({
      name: "question_mark_membership_id_fk",
      columns: [t.hospitalId, t.membershipId],
      foreignColumns: [membership.hospitalId, membership.id],
    }),
    foreignKey({
      name: "question_mark_question_id_fk",
      columns: [t.hospitalId, t.questionId],
      foreignColumns: [question.hospitalId, question.id],
    }),
  ],
);

export const studyCursor = pgTable(
  "study_cursor",
  {
    hospitalId: uuid("hospital_id").notNull(),
    membershipId: uuid("membership_id").notNull(),
    moduleId: uuid("module_id").notNull(),
    questionId: uuid("question_id").notNull(),
    updatedAt: instant("updated_at").notNull(),
  },
  (t) => [
    primaryKey({ name: "study_cursor_pk", columns: [t.membershipId, t.moduleId] }),
    foreignKey({
      name: "study_cursor_hospital_id_fk",
      columns: [t.hospitalId],
      foreignColumns: [hospital.id],
    }),
    foreignKey({
      name: "study_cursor_membership_id_fk",
      columns: [t.hospitalId, t.membershipId],
      foreignColumns: [membership.hospitalId, membership.id],
    }),
    foreignKey({
      name: "study_cursor_module_id_fk",
      columns: [t.hospitalId, t.moduleId],
      foreignColumns: [studyModule.hospitalId, studyModule.id],
    }),
    foreignKey({
      name: "study_cursor_question_id_fk",
      columns: [t.hospitalId, t.questionId],
      foreignColumns: [question.hospitalId, question.id],
    }),
  ],
);

export const attempt = pgTable(
  "attempt",
  {
    id: uuid("id").primaryKey(),
    hospitalId: uuid("hospital_id").notNull(),
    membershipId: uuid("membership_id").notNull(),
    moduleId: uuid("module_id").notNull(),
    status: text("status").notNull().default("open"),
    config: jsonb("config").notNull(),
    deadlineAt: instant("deadline_at"),
    createdAt: instant("created_at").notNull().defaultNow(),
    closedAt: instant("closed_at"),
    correctCount: integer("correct_count"),
    score: numeric("score", { precision: 3, scale: 1 }),
  },
  (t) => [
    check("attempt_status_ck", sql`${t.status} in ('open', 'submitted', 'expired')`),
    check(
      "attempt_result_ck",
      sql`num_nulls(${t.score}, ${t.correctCount}, ${t.closedAt}) = case when ${t.status} = 'open' then 3 else 0 end`,
    ),
    unique("attempt_hospital_id_membership_id_id_uq").on(t.hospitalId, t.membershipId, t.id),
    index("attempt_hospital_id_membership_id_module_id_idx").on(
      t.hospitalId,
      t.membershipId,
      t.moduleId,
    ),
    foreignKey({
      name: "attempt_hospital_id_fk",
      columns: [t.hospitalId],
      foreignColumns: [hospital.id],
    }),
    foreignKey({
      name: "attempt_membership_id_fk",
      columns: [t.hospitalId, t.membershipId],
      foreignColumns: [membership.hospitalId, membership.id],
    }),
    foreignKey({
      name: "attempt_module_id_fk",
      columns: [t.hospitalId, t.moduleId],
      foreignColumns: [studyModule.hospitalId, studyModule.id],
    }),
  ],
);

export const attemptItem = pgTable(
  "attempt_item",
  {
    id: uuid("id").primaryKey(),
    hospitalId: uuid("hospital_id").notNull(),
    membershipId: uuid("membership_id").notNull(),
    attemptId: uuid("attempt_id").notNull(),
    position: integer("position").notNull(),
    questionId: uuid("question_id").notNull(),
    versionId: uuid("version_id").notNull(),
    optionOrder: jsonb("option_order").$type<number[]>().notNull(),
    selected: text("selected"),
  },
  (t) => [
    unique("attempt_item_attempt_id_position_uq").on(t.attemptId, t.position),
    unique("attempt_item_attempt_id_question_id_uq").on(t.attemptId, t.questionId),
    foreignKey({
      name: "attempt_item_hospital_id_fk",
      columns: [t.hospitalId],
      foreignColumns: [hospital.id],
    }),
    foreignKey({
      name: "attempt_item_attempt_id_fk",
      columns: [t.hospitalId, t.membershipId, t.attemptId],
      foreignColumns: [attempt.hospitalId, attempt.membershipId, attempt.id],
    }),
    foreignKey({
      name: "attempt_item_version_id_fk",
      columns: [t.hospitalId, t.questionId, t.versionId],
      foreignColumns: [questionVersion.hospitalId, questionVersion.questionId, questionVersion.id],
    }),
  ],
);

export const caseDecision = pgTable(
  "case_decision",
  {
    hospitalId: uuid("hospital_id").notNull(),
    membershipId: uuid("membership_id").notNull(),
    caseVersionId: uuid("case_version_id").notNull(),
    selected: text("selected").notNull(),
    decidedAt: instant("decided_at").notNull(),
  },
  (t) => [
    primaryKey({ name: "case_decision_pk", columns: [t.membershipId, t.caseVersionId] }),
    foreignKey({
      name: "case_decision_hospital_id_fk",
      columns: [t.hospitalId],
      foreignColumns: [hospital.id],
    }),
    foreignKey({
      name: "case_decision_membership_id_fk",
      columns: [t.hospitalId, t.membershipId],
      foreignColumns: [membership.hospitalId, membership.id],
    }),
    foreignKey({
      name: "case_decision_case_version_id_fk",
      columns: [t.hospitalId, t.caseVersionId],
      foreignColumns: [clinicalCaseVersion.hospitalId, clinicalCaseVersion.id],
    }),
  ],
);
