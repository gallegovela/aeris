// Banco de preguntas y sus versiones. Todo filtrado por `hospital_id`; las
// retiradas y las de módulos retirados no existen. Aquí no se importa nada privado.
import { and, asc, eq, inArray, isNull, max, sql } from "drizzle-orm";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import type { Tx } from "./hospitals.js";
import { uuidv7 } from "./id.js";
import { question, questionVersion, studyModule } from "./schema/content.js";
import { questionConfirmation } from "./schema/practice.js";

type Db = NodePgDatabase | Tx;

export type QuestionContent = {
  stem: string;
  options: string[];
  correct: string;
  explanation: string;
  reference: string | null;
  sourceUrl: string | null;
  imageFileId: string | null;
  imageUrl: string | null;
};

/** Con el contenido de la versión actual. */
export type QuestionRecord = QuestionContent & {
  id: string;
  moduleId: string;
  position: number;
  topic: string;
  version: number;
};

const BATCH = 500;

const current = (hospitalId: string) =>
  and(
    eq(question.hospitalId, hospitalId),
    isNull(question.retiredAt),
    isNull(studyModule.retiredAt),
  );

const ofModule = and(
  eq(studyModule.hospitalId, question.hospitalId),
  eq(studyModule.id, question.moduleId),
);

const currentVersion = and(
  eq(questionVersion.hospitalId, question.hospitalId),
  eq(questionVersion.id, question.currentVersionId),
);

function selectQuestions(db: Db) {
  return db
    .select({
      id: question.id,
      moduleId: question.moduleId,
      position: question.position,
      topic: question.topic,
      version: questionVersion.version,
      stem: questionVersion.stem,
      options: questionVersion.options,
      correct: questionVersion.correct,
      explanation: questionVersion.explanation,
      reference: questionVersion.reference,
      sourceUrl: questionVersion.sourceUrl,
      imageFileId: questionVersion.imageFileId,
      imageUrl: questionVersion.imageUrl,
    })
    .from(question)
    .innerJoin(studyModule, ofModule)
    .innerJoin(questionVersion, currentVersion);
}

/** Vigentes, por `position`. */
export async function listQuestions(
  db: Db,
  hospitalId: string,
  moduleId: string,
): Promise<QuestionRecord[]> {
  return selectQuestions(db)
    .where(and(current(hospitalId), eq(question.moduleId, moduleId)))
    .orderBy(asc(question.position));
}

export async function findQuestion(
  db: Db,
  hospitalId: string,
  id: string,
): Promise<QuestionRecord | null> {
  const [row] = await selectQuestions(db).where(and(current(hospitalId), eq(question.id, id)));
  return row ?? null;
}

export type StudyQuestionRecord = QuestionContent & {
  questionId: string;
  versionId: string;
  position: number;
  topic: string;
};

/** Pregunta vigente del módulo con la versión pedida (de esa pregunta) o, sin ella, la actual. */
export async function findStudyQuestion(
  db: Db,
  hospitalId: string,
  moduleId: string,
  questionId: string,
  versionId?: string,
): Promise<StudyQuestionRecord | null> {
  const [row] = await db
    .select({
      questionId: question.id,
      versionId: questionVersion.id,
      position: question.position,
      topic: question.topic,
      stem: questionVersion.stem,
      options: questionVersion.options,
      correct: questionVersion.correct,
      explanation: questionVersion.explanation,
      reference: questionVersion.reference,
      sourceUrl: questionVersion.sourceUrl,
      imageFileId: questionVersion.imageFileId,
      imageUrl: questionVersion.imageUrl,
    })
    .from(question)
    .innerJoin(studyModule, ofModule)
    .innerJoin(
      questionVersion,
      and(
        eq(questionVersion.hospitalId, question.hospitalId),
        eq(questionVersion.questionId, question.id),
        eq(questionVersion.id, versionId ?? question.currentVersionId),
      ),
    )
    .where(and(current(hospitalId), eq(question.moduleId, moduleId), eq(question.id, questionId)));
  return row ?? null;
}

/** Vigentes, por `position`, con la versión actual: de dónde salen los simulacros. */
export async function listSimulationPool(
  db: Db,
  hospitalId: string,
  moduleId: string,
): Promise<
  { questionId: string; versionId: string; position: number; topic: string; optionCount: number }[]
> {
  return db
    .select({
      questionId: question.id,
      versionId: questionVersion.id,
      position: question.position,
      topic: question.topic,
      optionCount: sql<number>`jsonb_array_length(${questionVersion.options})`.mapWith(Number),
    })
    .from(question)
    .innerJoin(studyModule, ofModule)
    .innerJoin(questionVersion, currentVersion)
    .where(and(current(hospitalId), eq(question.moduleId, moduleId)))
    .orderBy(asc(question.position));
}

/** Por id de versión. Incluye preguntas retiradas; el tema es el actual de la pregunta. */
export async function listVersionContents(
  db: Db,
  hospitalId: string,
  versionIds: readonly string[],
): Promise<Map<string, QuestionContent & { topic: string }>> {
  const contents = new Map<string, QuestionContent & { topic: string }>();
  for (let start = 0; start < versionIds.length; start += BATCH) {
    const rows = await db
      .select({
        versionId: questionVersion.id,
        topic: question.topic,
        stem: questionVersion.stem,
        options: questionVersion.options,
        correct: questionVersion.correct,
        explanation: questionVersion.explanation,
        reference: questionVersion.reference,
        sourceUrl: questionVersion.sourceUrl,
        imageFileId: questionVersion.imageFileId,
        imageUrl: questionVersion.imageUrl,
      })
      .from(questionVersion)
      .innerJoin(
        question,
        and(
          eq(question.hospitalId, questionVersion.hospitalId),
          eq(question.id, questionVersion.questionId),
        ),
      )
      .where(
        and(
          eq(questionVersion.hospitalId, hospitalId),
          inArray(questionVersion.id, versionIds.slice(start, start + BATCH)),
        ),
      );
    for (const { versionId, ...content } of rows) contents.set(versionId, content);
  }
  return contents;
}

/** Módulos donde la membresía confirmó una versión con ese fichero, en preguntas y módulos vigentes. */
export async function confirmedImageModules(
  db: Db,
  hospitalId: string,
  membershipId: string,
  fileId: string,
): Promise<{ moduleId: string }[]> {
  return db
    .select({ moduleId: question.moduleId })
    .from(questionConfirmation)
    .innerJoin(
      question,
      and(
        eq(question.hospitalId, questionConfirmation.hospitalId),
        eq(question.id, questionConfirmation.questionId),
      ),
    )
    .innerJoin(studyModule, ofModule)
    .innerJoin(
      questionVersion,
      and(
        eq(questionVersion.hospitalId, questionConfirmation.hospitalId),
        eq(questionVersion.id, questionConfirmation.versionId),
      ),
    )
    .where(
      and(
        current(hospitalId),
        eq(questionConfirmation.membershipId, membershipId),
        eq(questionVersion.imageFileId, fileId),
      ),
    );
}

/** Las retiradas también cuentan: su número no se reutiliza. */
export async function nextPosition(tx: Tx, hospitalId: string, moduleId: string): Promise<number> {
  const [row] = await tx
    .select({ last: max(question.position) })
    .from(question)
    .where(and(eq(question.hospitalId, hospitalId), eq(question.moduleId, moduleId)));
  return (row?.last ?? 0) + 1;
}

const versionValues = ({ reference, ...content }: QuestionContent) => ({
  stem: content.stem,
  options: content.options,
  correct: content.correct,
  explanation: content.explanation,
  reference: reference || null,
  sourceUrl: content.sourceUrl,
  imageFileId: content.imageFileId,
  imageUrl: content.imageUrl,
});

/** Cada pregunta con su versión 1. */
export async function insertQuestions(
  tx: Tx,
  hospitalId: string,
  moduleId: string,
  items: (QuestionContent & { id: string; topic: string; position: number })[],
): Promise<void> {
  for (let start = 0; start < items.length; start += BATCH) {
    const batch = items.slice(start, start + BATCH);
    // La versión actual se enlaza después: las dos claves ajenas se cruzan.
    await tx.insert(question).values(
      batch.map(({ id, topic, position }) => ({ id, hospitalId, moduleId, topic, position })),
    );
    await tx.insert(questionVersion).values(
      batch.map((item) => ({
        ...versionValues(item),
        id: uuidv7(),
        hospitalId,
        questionId: item.id,
        version: 1,
      })),
    );
    await tx
      .update(question)
      .set({ currentVersionId: sql`${questionVersion.id}` })
      .from(questionVersion)
      .where(
        and(
          eq(question.hospitalId, hospitalId),
          eq(questionVersion.hospitalId, question.hospitalId),
          eq(questionVersion.questionId, question.id),
          inArray(
            question.id,
            batch.map((item) => item.id),
          ),
        ),
      );
  }
}

/** Versión nueva y actual; el tema no está versionado. */
export async function appendVersion(
  tx: Tx,
  hospitalId: string,
  questionId: string,
  input: QuestionContent & { topic: string; version: number },
): Promise<void> {
  const id = uuidv7();
  await tx
    .insert(questionVersion)
    .values({ ...versionValues(input), id, hospitalId, questionId, version: input.version });
  await tx
    .update(question)
    .set({ currentVersionId: id, topic: input.topic })
    .where(and(eq(question.hospitalId, hospitalId), eq(question.id, questionId)));
}

export async function retireQuestionRow(
  tx: Tx,
  hospitalId: string,
  id: string,
  now: Date,
): Promise<void> {
  await tx
    .update(question)
    .set({ retiredAt: now })
    .where(and(eq(question.hospitalId, hospitalId), eq(question.id, id)));
}

/** Preguntas vigentes cuya versión ACTUAL usa ese fichero. */
export async function questionsUsingImage(
  db: Db,
  hospitalId: string,
  fileId: string,
): Promise<{ moduleId: string }[]> {
  return db
    .select({ moduleId: question.moduleId })
    .from(question)
    .innerJoin(studyModule, ofModule)
    .innerJoin(questionVersion, currentVersion)
    .where(and(current(hospitalId), eq(questionVersion.imageFileId, fileId)));
}
