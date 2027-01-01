// Respuestas, marcas y cursor del estudio guiado. Único sitio que los lee y los
// escribe: todo se filtra por el hospital y la membresía del titular.
import { and, eq } from "drizzle-orm";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import type { Tx } from "../hospitals.js";
import { question } from "../schema/content.js";
import { questionConfirmation } from "../schema/practice.js";
import { questionAnswer, questionMark, studyCursor } from "../schema/private.js";
import type { PrivateScope } from "./index.js";

type Db = NodePgDatabase | Tx;

export type StoredAnswer = {
  questionId: string;
  versionId: string;
  selected: string;
  isCorrect: boolean;
};

const answerColumns = {
  questionId: questionConfirmation.questionId,
  versionId: questionConfirmation.versionId,
  selected: questionAnswer.selected,
  isCorrect: questionAnswer.isCorrect,
};

const ofConfirmation = and(
  eq(questionConfirmation.hospitalId, questionAnswer.hospitalId),
  eq(questionConfirmation.membershipId, questionAnswer.membershipId),
  eq(questionConfirmation.id, questionAnswer.confirmationId),
);

const ownAnswers = (scope: PrivateScope) =>
  and(
    eq(questionAnswer.hospitalId, scope.hospitalId),
    eq(questionAnswer.membershipId, scope.ownerMembershipId),
  );

export async function listStudyAnswers(
  db: Db,
  scope: PrivateScope,
  moduleId: string,
): Promise<StoredAnswer[]> {
  return db
    .select(answerColumns)
    .from(questionAnswer)
    .innerJoin(questionConfirmation, ofConfirmation)
    .innerJoin(
      question,
      and(
        eq(question.hospitalId, questionConfirmation.hospitalId),
        eq(question.id, questionConfirmation.questionId),
      ),
    )
    .where(and(ownAnswers(scope), eq(question.moduleId, moduleId)));
}

export async function findStudyAnswer(
  db: Db,
  scope: PrivateScope,
  questionId: string,
): Promise<StoredAnswer | null> {
  const [row] = await db
    .select(answerColumns)
    .from(questionAnswer)
    .innerJoin(questionConfirmation, ofConfirmation)
    .where(and(ownAnswers(scope), eq(questionConfirmation.questionId, questionId)));
  return row ?? null;
}

export async function insertStudyAnswer(
  tx: Tx,
  scope: PrivateScope,
  input: { confirmationId: string; selected: string; isCorrect: boolean },
): Promise<void> {
  await tx.insert(questionAnswer).values({
    ...input,
    hospitalId: scope.hospitalId,
    membershipId: scope.ownerMembershipId,
  });
}

export async function listStudyMarks(
  db: Db,
  scope: PrivateScope,
  moduleId: string,
): Promise<{ questionId: string; favorite: boolean; doubtful: boolean }[]> {
  return db
    .select({
      questionId: questionMark.questionId,
      favorite: questionMark.favorite,
      doubtful: questionMark.doubtful,
    })
    .from(questionMark)
    .innerJoin(
      question,
      and(
        eq(question.hospitalId, questionMark.hospitalId),
        eq(question.id, questionMark.questionId),
      ),
    )
    .where(
      and(
        eq(questionMark.hospitalId, scope.hospitalId),
        eq(questionMark.membershipId, scope.ownerMembershipId),
        eq(question.moduleId, moduleId),
      ),
    );
}

export async function saveStudyMarks(
  db: Db,
  scope: PrivateScope,
  questionId: string,
  marks: { favorite: boolean; doubtful: boolean },
): Promise<void> {
  const values = { favorite: marks.favorite, doubtful: marks.doubtful };
  await db
    .insert(questionMark)
    .values({
      ...values,
      hospitalId: scope.hospitalId,
      membershipId: scope.ownerMembershipId,
      questionId,
    })
    .onConflictDoUpdate({
      target: [questionMark.membershipId, questionMark.questionId],
      set: values,
      setWhere: eq(questionMark.hospitalId, scope.hospitalId),
    });
}

export async function findStudyCursor(
  db: Db,
  scope: PrivateScope,
  moduleId: string,
): Promise<string | null> {
  const [row] = await db
    .select({ questionId: studyCursor.questionId })
    .from(studyCursor)
    .where(
      and(
        eq(studyCursor.hospitalId, scope.hospitalId),
        eq(studyCursor.membershipId, scope.ownerMembershipId),
        eq(studyCursor.moduleId, moduleId),
      ),
    );
  return row?.questionId ?? null;
}

export async function saveStudyCursor(
  db: Db,
  scope: PrivateScope,
  moduleId: string,
  questionId: string,
  now: Date,
): Promise<void> {
  await db
    .insert(studyCursor)
    .values({
      hospitalId: scope.hospitalId,
      membershipId: scope.ownerMembershipId,
      moduleId,
      questionId,
      updatedAt: now,
    })
    .onConflictDoUpdate({
      target: [studyCursor.membershipId, studyCursor.moduleId],
      set: { questionId, updatedAt: now },
      setWhere: eq(studyCursor.hospitalId, scope.hospitalId),
    });
}
