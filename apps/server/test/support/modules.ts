// Módulos en los tests de integración: llamadas a la API y preguntas ficticias.
import { question, questionVersion, recordConfirmation, uuidv7 } from "@aeris/db";
import type { ModuleDetail, ModuleOptions, ModulesResponse } from "@aeris/shared";
import { eq } from "drizzle-orm";
import { expect } from "vitest";
import { type Harness, uniqueEmail } from "./auth.js";

export const moduleInput = (change: Record<string, unknown> = {}) => ({
  name: "Módulo ficticio",
  cover: 1,
  description: "",
  syllabus: "",
  courseIds: [] as string[],
  residentIds: [] as string[],
  startDate: null,
  dueDate: null,
  mandatory: false,
  simulationsAllowed: false,
  pilotNotice: false,
  activities: [],
  bibliography: [],
  ...change,
});

export const postModule = (h: Harness, cookie: string, body: unknown) =>
  h.call("/api/modules", { method: "POST", cookie, body });

export const putModule = (h: Harness, cookie: string, id: string, body: unknown) =>
  h.call(`/api/modules/${id}`, { method: "PUT", cookie, body });

export const publish = (h: Harness, cookie: string, id: string) =>
  h.call(`/api/modules/${id}/publish`, { method: "POST", cookie });

export const unpublish = (h: Harness, cookie: string, id: string) =>
  h.call(`/api/modules/${id}/unpublish`, { method: "POST", cookie });

export const detail = (h: Harness, cookie: string, id: string) =>
  h.call(`/api/modules/${id}`, { cookie });

export async function detailOf(h: Harness, cookie: string, id: string): Promise<ModuleDetail> {
  const response = await detail(h, cookie, id);
  expect(response.status).toBe(200);
  return response.body as unknown as ModuleDetail;
}

export async function catalogOf(h: Harness, cookie: string): Promise<ModulesResponse> {
  const response = await h.call("/api/modules", { cookie });
  expect(response.status).toBe(200);
  return response.body as unknown as ModulesResponse;
}

export const namesOf = async (h: Harness, cookie: string) =>
  (await catalogOf(h, cookie)).modules.map((m) => m.name).sort();

export async function optionsOf(h: Harness, cookie: string): Promise<ModuleOptions> {
  const response = await h.call("/api/module-options", { cookie });
  expect(response.status).toBe(200);
  return response.body as unknown as ModuleOptions;
}

export async function createdModule(
  h: Harness,
  cookie: string,
  itineraryId: string,
  change: Record<string, unknown> = {},
): Promise<string> {
  const response = await postModule(h, cookie, { ...moduleInput(change), itineraryId });
  expect(response.status).toBe(201);
  return (response.body as unknown as { id: string }).id;
}

/** Preguntas ficticias con su versión, directas en la base de datos. */
export async function addQuestions(
  h: Harness,
  hospitalId: string,
  moduleId: string,
  size: number,
): Promise<{ id: string; versionId: string }[]> {
  const questions = Array.from({ length: size }, () => ({ id: uuidv7(), versionId: uuidv7() }));
  for (const [index, { id, versionId }] of questions.entries()) {
    await h.db
      .insert(question)
      .values({ id, hospitalId, moduleId, position: index + 1, topic: "Tema ficticio" });
    await h.db.insert(questionVersion).values({
      id: versionId,
      hospitalId,
      questionId: id,
      version: 1,
      stem: "Pregunta ficticia",
      options: ["Opción 1", "Opción 2"],
      correct: "A",
      explanation: "Comentario ficticio.",
    });
    await h.db.update(question).set({ currentVersionId: versionId }).where(eq(question.id, id));
  }
  return questions;
}

export const retire = (h: Harness, questionId: string) =>
  h.db.update(question).set({ retiredAt: h.clock.now }).where(eq(question.id, questionId));

export async function confirm(
  h: Harness,
  hospitalId: string,
  membershipId: string,
  q: { id: string; versionId: string },
): Promise<void> {
  await recordConfirmation(h.db, {
    hospitalId,
    membershipId,
    questionId: q.id,
    versionId: q.versionId,
    now: h.clock.now,
  });
}

/** Residente con sesión, en R1 salvo que se indique otro curso. */
export async function residentOf(
  h: Harness,
  hospitalId: string,
  course: "R1" | "R2" | "R3" = "R1",
) {
  const email = uniqueEmail("residente");
  // Sin el correo en el alias: sale hacia el equipo docente.
  const alias = `Alias ${uuidv7().slice(-12)}`;
  const member = await h.addMember(hospitalId, email, { resident: course, alias });
  return { email, ...member, cookie: await h.signIn(email) };
}
