// Estudio guiado en los tests de integración: llamadas a la API y entorno.
import { moduleCompletion, questionConfirmation } from "@aeris/db";
import type { StudyQuestion, StudyState } from "@aeris/shared";
import { asc } from "drizzle-orm";
import { expect } from "vitest";
import {
  questionAnswer,
  questionMark,
  studyCursor,
} from "../../../../packages/db/src/schema/private.js";
import type { Harness } from "./auth.js";
import { addQuestions, publish, residentOf } from "./modules.js";
import { bankSetup } from "./questions.js";

/** Módulo publicado para R1, con sus preguntas (correcta: A) y un residente. */
export async function studySetup(h: Harness, size = 3, change: Record<string, unknown> = {}) {
  const s = await bankSetup(h, change);
  const questions = await addQuestions(h, s.hospital.id, s.moduleId, size);
  expect((await publish(h, s.tutor, s.moduleId)).status).toBe(204);
  const resident = await residentOf(h, s.hospital.id);
  const [first, second, third] = questions.map((q) => q);
  if (!first) throw new Error("Faltan preguntas");
  return { ...s, questions, first, second: second ?? first, third: third ?? first, resident };
}

export const getState = (h: Harness, cookie: string, moduleId: string) =>
  h.call(`/api/study/${moduleId}`, { cookie });

export async function stateOf(h: Harness, cookie: string, moduleId: string): Promise<StudyState> {
  const response = await getState(h, cookie, moduleId);
  expect(response.status).toBe(200);
  return response.body as unknown as StudyState;
}

export const getStudy = (h: Harness, cookie: string, moduleId: string, questionId: string) =>
  h.call(`/api/study/${moduleId}/questions/${questionId}`, { cookie });

export async function studyOf(
  h: Harness,
  cookie: string,
  moduleId: string,
  questionId: string,
): Promise<StudyQuestion> {
  const response = await getStudy(h, cookie, moduleId, questionId);
  expect(response.status).toBe(200);
  return response.body as unknown as StudyQuestion;
}

export const confirmStudy = (
  h: Harness,
  cookie: string,
  moduleId: string,
  q: { id: string; versionId: string },
  selected = "A",
) =>
  h.call(`/api/study/${moduleId}/questions/${q.id}/confirm`, {
    method: "POST",
    cookie,
    body: { selected, versionId: q.versionId },
  });

export const putCursor = (h: Harness, cookie: string, moduleId: string, questionId: string) =>
  h.call(`/api/study/${moduleId}/cursor`, { method: "PUT", cookie, body: { questionId } });

export const putMarks = (
  h: Harness,
  cookie: string,
  moduleId: string,
  questionId: string,
  marks: { favorite: boolean; doubtful: boolean },
) =>
  h.call(`/api/study/${moduleId}/questions/${questionId}/marks`, {
    method: "PUT",
    cookie,
    body: marks,
  });

/** Las cinco operaciones sobre una pregunta: sus códigos de estado. */
export async function allStatuses(
  h: Harness,
  cookie: string,
  moduleId: string,
  q: { id: string; versionId: string },
): Promise<number[]> {
  return [
    (await getState(h, cookie, moduleId)).status,
    (await getStudy(h, cookie, moduleId, q.id)).status,
    (await confirmStudy(h, cookie, moduleId, q)).status,
    (await putCursor(h, cookie, moduleId, q.id)).status,
    (await putMarks(h, cookie, moduleId, q.id, { favorite: true, doubtful: true })).status,
  ];
}

/** Todo lo que escribe el estudio. */
export async function studyRows(h: Harness) {
  return {
    confirmations: await h.db
      .select()
      .from(questionConfirmation)
      .orderBy(asc(questionConfirmation.id)),
    answers: await h.db.select().from(questionAnswer),
    marks: await h.db.select().from(questionMark),
    cursors: await h.db.select().from(studyCursor),
    completions: await h.db.select().from(moduleCompletion),
  };
}

export const NOTHING = { confirmations: [], answers: [], marks: [], cursors: [], completions: [] };
