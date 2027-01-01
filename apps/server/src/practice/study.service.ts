// Estudio guiado (M07). Respuestas, marcas y cursor son del titular: solo se leen
// por el repositorio privado, con el ámbito que sale del actor.
import {
  findStudyQuestion,
  listQuestions,
  moduleProgress,
  recordConfirmation,
  recordModuleCompletion,
  type StudyQuestionRecord,
} from "@aeris/db";
import {
  findStudyAnswer,
  findStudyCursor,
  insertStudyAnswer,
  listStudyAnswers,
  listStudyMarks,
  type PrivateScope,
  saveStudyCursor,
  saveStudyMarks,
  type StoredAnswer,
} from "@aeris/db/private";
import {
  type Actor,
  type ConfirmInput,
  type ConfirmResult,
  DomainError,
  LETTERS,
  letterSchema,
  type MarksInput,
  resumeQuestionId,
  type StudyMapItem,
  type StudyQuestion,
  type StudyState,
} from "@aeris/shared";
import { sql } from "drizzle-orm";
import type { AppDeps } from "../app.js";
import { studyAccess } from "./access.js";

export type StudyDeps = Pick<AppDeps, "db"> & { now: () => Date };

/** Campo a campo: sin respuesta no sale la solución, el comentario ni las fuentes. */
function toStudyQuestion(
  record: StudyQuestionRecord,
  answer: Pick<StoredAnswer, "selected"> | null,
): StudyQuestion {
  return {
    questionId: record.questionId,
    versionId: record.versionId,
    position: record.position,
    topic: record.topic,
    stem: record.stem,
    options: record.options,
    imageFileId: record.imageFileId,
    imageUrl: record.imageUrl,
    answer: answer && {
      selected: letterSchema.parse(answer.selected),
      correct: letterSchema.parse(record.correct),
      explanation: record.explanation,
      reference: record.reference ?? "",
      sourceUrl: record.sourceUrl,
    },
  };
}

type Db = Parameters<typeof findStudyQuestion>[0];

/** La pregunta vigente del módulo; retirada, ajena o inexistente: 404. */
async function currentQuestion(
  db: Db,
  hospitalId: string,
  moduleId: string,
  questionId: string,
  versionId?: string,
): Promise<StudyQuestionRecord> {
  const found = await findStudyQuestion(db, hospitalId, moduleId, questionId, versionId);
  if (!found) throw new DomainError("NotFound");
  return found;
}

/** Con respuesta, la versión confirmada; sin ella, la actual. */
async function viewQuestion(
  db: Db,
  scope: PrivateScope,
  moduleId: string,
  questionId: string,
): Promise<StudyQuestion> {
  const answer = await findStudyAnswer(db, scope, questionId);
  const record = await currentQuestion(
    db,
    scope.hospitalId,
    moduleId,
    questionId,
    answer?.versionId,
  );
  return toStudyQuestion(record, answer);
}

/** El mapa de las preguntas vigentes, con su tema: también lo filtran los simulacros. */
export async function loadStudyItems(
  db: Db,
  scope: PrivateScope,
  moduleId: string,
): Promise<(StudyMapItem & { topic: string })[]> {
  const questions = await listQuestions(db, scope.hospitalId, moduleId);
  const answers = new Map(
    (await listStudyAnswers(db, scope, moduleId)).map((a) => [a.questionId, a]),
  );
  const marks = new Map(
    (await listStudyMarks(db, scope, moduleId)).map((m) => [m.questionId, m]),
  );
  return questions.map((q) => {
    const answer = answers.get(q.id);
    const mark = marks.get(q.id);
    return {
      questionId: q.id,
      position: q.position,
      topic: q.topic,
      status: !answer ? "pending" : answer.isCorrect ? "ok" : "ko",
      favorite: mark?.favorite ?? false,
      doubtful: mark?.doubtful ?? false,
    };
  });
}

export async function getStudyState(
  deps: StudyDeps,
  actor: Actor,
  moduleId: string,
): Promise<StudyState> {
  const { scope, record } = await studyAccess(deps.db, actor, moduleId);
  // El mapa del estudio no lleva el tema.
  const items = (await loadStudyItems(deps.db, scope, moduleId)).map(
    ({ questionId, position, status, favorite, doubtful }): StudyMapItem => ({
      questionId,
      position,
      status,
      favorite,
      doubtful,
    }),
  );
  const cursor = await findStudyCursor(deps.db, scope, moduleId);
  const progress = await moduleProgress(deps.db, {
    hospitalId: scope.hospitalId,
    membershipId: scope.ownerMembershipId,
    moduleId,
  });

  return {
    module: { id: record.id, name: record.name },
    items,
    resumeQuestionId: resumeQuestionId(items, cursor),
    progress,
  };
}

export async function getStudyQuestion(
  deps: StudyDeps,
  actor: Actor,
  moduleId: string,
  questionId: string,
): Promise<StudyQuestion> {
  const { scope } = await studyAccess(deps.db, actor, moduleId);
  return viewQuestion(deps.db, scope, moduleId, questionId);
}

export async function confirmAnswer(
  deps: StudyDeps,
  actor: Actor,
  moduleId: string,
  questionId: string,
  input: ConfirmInput,
): Promise<ConfirmResult> {
  const { scope } = await studyAccess(deps.db, actor, moduleId);
  const { hospitalId, ownerMembershipId: membershipId } = scope;
  const ofModule = { hospitalId, membershipId, moduleId };

  return deps.db.transaction(async (tx) => {
    // De una en una por residente y módulo: dos confirmaciones simultáneas de las
    // dos últimas pendientes no se verían y el módulo no quedaría completado.
    const key = `${membershipId}:${moduleId}`;
    await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${key}, 0))`);

    const current = await currentQuestion(tx, hospitalId, moduleId, questionId);
    if (await findStudyAnswer(tx, scope, questionId)) {
      return {
        alreadyConfirmed: true,
        question: await viewQuestion(tx, scope, moduleId, questionId),
        progress: await moduleProgress(tx, ofModule),
      };
    }
    if (input.versionId !== current.versionId) throw new DomainError("QuestionChanged");
    if (LETTERS.indexOf(input.selected) >= current.options.length) {
      throw new DomainError("ValidationError");
    }

    const now = deps.now();
    const { confirmationId, created } = await recordConfirmation(tx, {
      hospitalId,
      membershipId,
      questionId,
      versionId: current.versionId,
      now,
    });
    if (!created) throw new Error("La pregunta ya estaba confirmada");
    await insertStudyAnswer(tx, scope, {
      confirmationId,
      selected: input.selected,
      isCorrect: input.selected === current.correct,
    });
    await saveStudyCursor(tx, scope, moduleId, questionId, now);

    const progress = await moduleProgress(tx, ofModule);
    if (progress.total > 0 && progress.done === progress.total) {
      await recordModuleCompletion(tx, { ...ofModule, now });
    }
    return {
      alreadyConfirmed: false,
      question: toStudyQuestion(current, { selected: input.selected }),
      progress,
    };
  });
}

export async function setCursor(
  deps: StudyDeps,
  actor: Actor,
  moduleId: string,
  questionId: string,
): Promise<void> {
  const { scope } = await studyAccess(deps.db, actor, moduleId);
  await currentQuestion(deps.db, scope.hospitalId, moduleId, questionId);
  await saveStudyCursor(deps.db, scope, moduleId, questionId, deps.now());
}

export async function setMarks(
  deps: StudyDeps,
  actor: Actor,
  moduleId: string,
  questionId: string,
  input: MarksInput,
): Promise<void> {
  const { scope } = await studyAccess(deps.db, actor, moduleId);
  await currentQuestion(deps.db, scope.hospitalId, moduleId, questionId);
  await saveStudyMarks(deps.db, scope, questionId, input);
}
