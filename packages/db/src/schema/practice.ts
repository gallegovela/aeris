import {
  foreignKey,
  index,
  pgTable,
  primaryKey,
  smallint,
  timestamp,
  unique,
  uuid,
} from "drizzle-orm/pg-core";
import { question, questionVersion, studyModule } from "./content.js";
import { hospital, membership } from "./core.js";

const instant = (name: string) => timestamp(name, { withTimezone: true });

export const questionConfirmation = pgTable(
  "question_confirmation",
  {
    id: uuid("id").primaryKey(),
    hospitalId: uuid("hospital_id").notNull(),
    membershipId: uuid("membership_id").notNull(),
    questionId: uuid("question_id").notNull(),
    versionId: uuid("version_id").notNull(),
    confirmedAt: instant("confirmed_at").notNull(),
    confirmedYear: smallint("confirmed_year").notNull(),
  },
  (t) => [
    unique("question_confirmation_membership_id_question_id_uq").on(t.membershipId, t.questionId),
    unique("question_confirmation_hospital_id_membership_id_id_uq").on(
      t.hospitalId,
      t.membershipId,
      t.id,
    ),
    index("question_confirmation_hospital_id_question_id_idx").on(t.hospitalId, t.questionId),
    foreignKey({
      name: "question_confirmation_hospital_id_fk",
      columns: [t.hospitalId],
      foreignColumns: [hospital.id],
    }),
    foreignKey({
      name: "question_confirmation_membership_id_fk",
      columns: [t.hospitalId, t.membershipId],
      foreignColumns: [membership.hospitalId, membership.id],
    }),
    foreignKey({
      name: "question_confirmation_question_id_fk",
      columns: [t.hospitalId, t.questionId],
      foreignColumns: [question.hospitalId, question.id],
    }),
    foreignKey({
      name: "question_confirmation_version_id_fk",
      columns: [t.hospitalId, t.questionId, t.versionId],
      foreignColumns: [questionVersion.hospitalId, questionVersion.questionId, questionVersion.id],
    }),
  ],
);

export const moduleCompletion = pgTable(
  "module_completion",
  {
    hospitalId: uuid("hospital_id").notNull(),
    membershipId: uuid("membership_id").notNull(),
    moduleId: uuid("module_id").notNull(),
    completedAt: instant("completed_at").notNull(),
  },
  (t) => [
    primaryKey({ name: "module_completion_pk", columns: [t.membershipId, t.moduleId] }),
    foreignKey({
      name: "module_completion_hospital_id_fk",
      columns: [t.hospitalId],
      foreignColumns: [hospital.id],
    }),
    foreignKey({
      name: "module_completion_membership_id_fk",
      columns: [t.hospitalId, t.membershipId],
      foreignColumns: [membership.hospitalId, membership.id],
    }),
    foreignKey({
      name: "module_completion_module_id_fk",
      columns: [t.hospitalId, t.moduleId],
      foreignColumns: [studyModule.hospitalId, studyModule.id],
    }),
  ],
);
