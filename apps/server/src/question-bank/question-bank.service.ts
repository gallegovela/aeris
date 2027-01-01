// Banco de preguntas: listado, alta, edición, retirada, importación y exportación.
// El hospital sale siempre del actor; ninguna respuesta lleva datos de residentes.
import {
  appendVersion,
  countQuestions,
  findModule,
  findQuestion,
  insertQuestions,
  listQuestions,
  lockModule,
  type ModuleRecord,
  nextPosition,
  type QuestionContent,
  type QuestionRecord,
  retireQuestionRow,
  type Tx,
  uuidv7,
} from "@aeris/db";
import {
  type Action,
  type Actor,
  can,
  type CsvReport,
  DomainError,
  letterSchema,
  outsideSyllabus,
  type QuestionDetail,
  type QuestionInput,
  type QuestionList,
  TOPIC_WARNING,
  topicsOf,
} from "@aeris/shared";
import type { AppDeps } from "../app.js";
import { membershipOf, readerOf } from "../courses/courses.service.js";
import { assertUsableFile } from "../files/files.service.js";
import { formatQuestionCsv, normalizeStem, parseQuestionCsv } from "./csv.js";

export type QuestionDeps = Pick<AppDeps, "db"> & { now: () => Date };

const IMAGE_ROW_ERROR =
  "La imagen interna no existe o no es una imagen de pregunta de este hospital.";

/** El módulo, si quien llama puede hacer `action` sobre su itinerario. */
function own(
  actor: Actor,
  hospitalId: string,
  record: ModuleRecord | null,
  action: Action,
): ModuleRecord {
  if (!record || !can(actor, action, { hospitalId, itineraryId: record.itineraryId })) {
    throw new DomainError("NotFound");
  }
  return record;
}

/** Bloqueado hasta el final: no se repiten números ni versiones. */
async function lockOwn(
  tx: Tx,
  actor: Actor,
  hospitalId: string,
  moduleId: string,
): Promise<ModuleRecord> {
  return own(actor, hospitalId, await lockModule(tx, hospitalId, moduleId), "question.write");
}

/**
 * La pregunta con su módulo bloqueado. La primera lectura solo da el `moduleId`,
 * que no cambia; todo lo demás sale de la segunda.
 */
async function lockQuestion(
  tx: Tx,
  actor: Actor,
  hospitalId: string,
  id: string,
): Promise<{ module: ModuleRecord; question: QuestionRecord }> {
  const found = await findQuestion(tx, hospitalId, id);
  if (!found) throw new DomainError("NotFound");
  const module = await lockOwn(tx, actor, hospitalId, found.moduleId);
  const question = await findQuestion(tx, hospitalId, id);
  if (!question) throw new DomainError("NotFound");
  return { module, question };
}

const contentOf = (input: QuestionInput): QuestionContent & { topic: string } => ({
  ...input,
  reference: input.reference || null,
});

const assertImage = async (deps: QuestionDeps, hospitalId: string, fileId: string | null) => {
  if (fileId === null) return;
  await assertUsableFile(deps.db, { hospitalId, fileId, purpose: "question_image" });
};

export async function listBank(
  deps: QuestionDeps,
  actor: Actor,
  moduleId: string,
): Promise<QuestionList> {
  const { hospitalId } = readerOf(actor);
  const record = own(
    actor,
    hospitalId,
    await findModule(deps.db, hospitalId, moduleId),
    "question.read",
  );
  const questions = await listQuestions(deps.db, hospitalId, moduleId);
  return {
    module: {
      id: record.id,
      name: record.name,
      published: record.published,
      pilotNotice: record.pilotNotice,
      topics: topicsOf(record.syllabus),
    },
    canEdit: can(actor, "question.write", { hospitalId, itineraryId: record.itineraryId }),
    questions: questions.map((q) => ({
      id: q.id,
      position: q.position,
      topic: q.topic,
      stem: q.stem,
      version: q.version,
      hasImage: q.imageFileId !== null || q.imageUrl !== null,
    })),
  };
}

export async function getQuestion(
  deps: QuestionDeps,
  actor: Actor,
  id: string,
): Promise<QuestionDetail> {
  const { hospitalId } = readerOf(actor);
  const found = await findQuestion(deps.db, hospitalId, id);
  if (!found) throw new DomainError("NotFound");
  own(actor, hospitalId, await findModule(deps.db, hospitalId, found.moduleId), "question.read");
  return {
    ...found,
    correct: letterSchema.parse(found.correct),
    reference: found.reference ?? "",
  };
}

export async function createQuestion(
  deps: QuestionDeps,
  actor: Actor,
  moduleId: string,
  input: QuestionInput,
): Promise<{ id: string }> {
  const { hospitalId } = membershipOf(actor);
  own(actor, hospitalId, await findModule(deps.db, hospitalId, moduleId), "question.write");
  await assertImage(deps, hospitalId, input.imageFileId);
  return deps.db.transaction(async (tx) => {
    await lockOwn(tx, actor, hospitalId, moduleId);
    const id = uuidv7();
    const position = await nextPosition(tx, hospitalId, moduleId);
    await insertQuestions(tx, hospitalId, moduleId, [{ ...contentOf(input), id, position }]);
    return { id };
  });
}

export async function updateQuestion(
  deps: QuestionDeps,
  actor: Actor,
  id: string,
  input: QuestionInput,
): Promise<void> {
  const { hospitalId } = membershipOf(actor);
  const found = await findQuestion(deps.db, hospitalId, id);
  if (!found) throw new DomainError("NotFound");
  own(actor, hospitalId, await findModule(deps.db, hospitalId, found.moduleId), "question.write");
  await assertImage(deps, hospitalId, input.imageFileId);
  await deps.db.transaction(async (tx) => {
    const { question } = await lockQuestion(tx, actor, hospitalId, id);
    await appendVersion(tx, hospitalId, id, {
      ...contentOf(input),
      version: question.version + 1,
    });
  });
}

export async function retireQuestion(
  deps: QuestionDeps,
  actor: Actor,
  id: string,
): Promise<void> {
  const { hospitalId } = membershipOf(actor);
  await deps.db.transaction(async (tx) => {
    const { module } = await lockQuestion(tx, actor, hospitalId, id);
    if (module.published && (await countQuestions(tx, hospitalId)).get(module.id) === 1) {
      throw new DomainError("LastPublishedQuestion");
    }
    await retireQuestionRow(tx, hospitalId, id, deps.now());
  });
}

export async function importQuestions(
  deps: QuestionDeps,
  actor: Actor,
  moduleId: string,
  data: Buffer,
): Promise<CsvReport> {
  const { hospitalId } = membershipOf(actor);
  own(actor, hospitalId, await findModule(deps.db, hospitalId, moduleId), "question.write");
  // Los errores de fichero salen antes de escribir.
  const { rows, errors } = parseQuestionCsv(data);

  const unusable = new Set<string>();
  const imageIds = new Set(rows.flatMap((r) => r.input.imageFileId ?? []));
  for (const fileId of imageIds) {
    try {
      await assertImage(deps, hospitalId, fileId);
    } catch (error) {
      if (!(error instanceof DomainError) || error.code !== "NotFound") throw error;
      unusable.add(fileId);
    }
  }

  return deps.db.transaction(async (tx) => {
    const record = await lockOwn(tx, actor, hospitalId, moduleId);
    const topics = topicsOf(record.syllabus);
    const seen = new Set(
      (await listQuestions(tx, hospitalId, moduleId)).map((q) => normalizeStem(q.stem)),
    );
    const report: CsvReport = { imported: 0, duplicates: [], errors: [...errors], warnings: [] };
    const items: Parameters<typeof insertQuestions>[3] = [];
    let position = await nextPosition(tx, hospitalId, moduleId);

    for (const { row, input } of rows) {
      if (input.imageFileId && unusable.has(input.imageFileId)) {
        report.errors.push({ row, message: IMAGE_ROW_ERROR });
        continue;
      }
      const key = normalizeStem(input.stem);
      if (seen.has(key)) {
        report.duplicates.push({ row, stem: input.stem });
        continue;
      }
      seen.add(key);
      if (outsideSyllabus(input.topic, topics)) {
        report.warnings.push({ row, message: TOPIC_WARNING });
      }
      items.push({ ...contentOf(input), id: uuidv7(), position });
      position += 1;
    }

    await insertQuestions(tx, hospitalId, moduleId, items);
    report.imported = items.length;
    report.errors.sort((a, b) => a.row - b.row);
    return report;
  });
}

export async function exportQuestions(
  deps: QuestionDeps,
  actor: Actor,
  moduleId: string,
): Promise<string> {
  const { hospitalId } = readerOf(actor);
  own(actor, hospitalId, await findModule(deps.db, hospitalId, moduleId), "question.read");
  return formatQuestionCsv(await listQuestions(deps.db, hospitalId, moduleId));
}

export function templateCsv(): string {
  return formatQuestionCsv([
    {
      topic: "Apendicitis",
      stem: "Pregunta ficticia de ejemplo",
      options: [1, 2, 3, 4].map((n) => `Opción ficticia ${n}`),
      correct: "A",
      explanation: "Comentario ficticio.",
      reference: null,
      sourceUrl: null,
      imageFileId: null,
      imageUrl: null,
    },
  ]);
}
