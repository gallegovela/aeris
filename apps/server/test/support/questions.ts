// Banco de preguntas en los tests de integración: llamadas a la API y entorno.
import {
  ensureAccount,
  insertFile,
  platformRoleAssignment,
  question,
  questionConfirmation,
  questionVersion,
  uuidv7,
} from "@aeris/db";
import type { QuestionDetail, QuestionList } from "@aeris/shared";
import { asc } from "drizzle-orm";
import { expect } from "vitest";
import { type Harness, uniqueEmail } from "./auth.js";
import { staffed } from "./courses.js";
import { createdModule } from "./modules.js";

export const questionInput = (change: Record<string, unknown> = {}) => ({
  topic: "Tema ficticio",
  stem: "Pregunta ficticia",
  options: ["Opción 1", "Opción 2"],
  correct: "A",
  explanation: "Comentario ficticio.",
  reference: "",
  sourceUrl: null,
  imageFileId: null,
  imageUrl: null,
  ...change,
});

export const bank = (h: Harness, cookie: string, moduleId: string) =>
  h.call(`/api/modules/${moduleId}/questions`, { cookie });

export async function bankOf(h: Harness, cookie: string, moduleId: string): Promise<QuestionList> {
  const response = await bank(h, cookie, moduleId);
  expect(response.status).toBe(200);
  return response.body as unknown as QuestionList;
}

export const getQuestion = (h: Harness, cookie: string, id: string) =>
  h.call(`/api/questions/${id}`, { cookie });

export async function questionOf(h: Harness, cookie: string, id: string): Promise<QuestionDetail> {
  const response = await getQuestion(h, cookie, id);
  expect(response.status).toBe(200);
  return response.body as unknown as QuestionDetail;
}

export const postQuestion = (h: Harness, cookie: string, moduleId: string, body: unknown) =>
  h.call(`/api/modules/${moduleId}/questions`, { method: "POST", cookie, body });

export async function createdQuestion(
  h: Harness,
  cookie: string,
  moduleId: string,
  change: Record<string, unknown> = {},
): Promise<string> {
  const response = await postQuestion(h, cookie, moduleId, questionInput(change));
  expect(response.status).toBe(201);
  return (response.body as unknown as { id: string }).id;
}

export const putQuestion = (h: Harness, cookie: string, id: string, body: unknown) =>
  h.call(`/api/questions/${id}`, { method: "PUT", cookie, body });

export const deleteQuestion = (h: Harness, cookie: string, id: string) =>
  h.call(`/api/questions/${id}`, { method: "DELETE", cookie });

export const importCsv = (h: Harness, cookie: string, moduleId: string, content: string | Buffer) => {
  const form = new FormData();
  form.set("file", new File([new Uint8Array(Buffer.from(content))], "preguntas.csv"));
  return h.upload(`/api/modules/${moduleId}/questions/import`, cookie, form);
};

export const exportCsv = (h: Harness, cookie: string, moduleId: string) =>
  h.download(`/api/modules/${moduleId}/questions/export`, cookie);

export const template = (h: Harness, cookie: string) =>
  h.download("/api/questions/csv-template", cookie);

/** Hospital con personal y un módulo en borrador del tutor, para R1. */
export async function bankSetup(h: Harness, change: Record<string, unknown> = {}) {
  const s = await staffed(h);
  const { itineraryId } = await h.courseNamed(s.hospital.id, "R1");
  const moduleId = await createdModule(h, s.tutor, itineraryId, {
    courseIds: [s.courses.R1],
    ...change,
  });
  return { ...s, itineraryId, moduleId };
}

/** Imagen de pregunta como dato: el contenido no hace falta. */
export async function addImageFile(
  h: Harness,
  hospitalId: string,
  ownerMembershipId: string,
  purpose: "question_image" | "case_image" = "question_image",
): Promise<string> {
  const id = uuidv7();
  await insertFile(h.db, {
    id,
    hospitalId,
    ownerMembershipId,
    purpose,
    mime: "image/png",
    bytes: 1,
    storageKey: `${hospitalId}/${id}`,
    encrypted: false,
  });
  return id;
}

export async function platformOn(h: Harness, hospitalId: string): Promise<string> {
  const email = uniqueEmail("plataforma");
  const accountId = await h.db.transaction((tx) => ensureAccount(tx, email));
  await h.db.insert(platformRoleAssignment).values({ accountId, role: "platform_admin" });
  const response = await h.call("/api/session/switch", {
    method: "POST",
    cookie: await h.signIn(email),
    body: { hospitalId },
  });
  expect(response.status).toBe(204);
  return response.cookie;
}

/** Preguntas, versiones y confirmaciones, para comprobar que nada cambia. */
export async function bankSnapshot(h: Harness) {
  return [
    await h.db.select().from(question).orderBy(asc(question.id)),
    await h.db.select().from(questionVersion).orderBy(asc(questionVersion.id)),
    await h.db.select().from(questionConfirmation).orderBy(asc(questionConfirmation.id)),
  ];
}
