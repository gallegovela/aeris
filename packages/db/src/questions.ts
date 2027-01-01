// Banco de preguntas y sus versiones. Todo filtrado por `hospital_id`; las
// retiradas y las de módulos retirados no existen. Aquí no se importa nada privado.
import { and, asc, eq, inArray, isNull, max, sql } from "drizzle-orm";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import type { Tx } from "./hospitals.js";
import { uuidv7 } from "./id.js";
import { question, questionVersion, studyModule } from "./schema/content.js";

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
