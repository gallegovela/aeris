// Casos clínicos en los tests de integración: llamadas a la API y entorno.
import { clinicalCase, clinicalCaseVersion } from "@aeris/db";
import type { CaseDetail, CaseList, CaseStaffList, CaseView } from "@aeris/shared";
import { asc } from "drizzle-orm";
import { expect } from "vitest";
import { caseDecision } from "../../../../packages/db/src/schema/private.js";
import type { Harness } from "./auth.js";
import { addQuestions, publish, residentOf } from "./modules.js";
import { bankSetup } from "./questions.js";

export const caseInput = (change: Record<string, unknown> = {}) => ({
  title: "Caso ficticio",
  body: "Historia inventada; no corresponde a ningún paciente.",
  options: ["Decisión 1", "Decisión 2"],
  referenceOption: "A",
  explanation: "Explicación ficticia.",
  imageFileId: null,
  published: true,
  ...change,
});

export const postCase = (h: Harness, cookie: string, moduleId: string, body: unknown) =>
  h.call(`/api/modules/${moduleId}/cases`, { method: "POST", cookie, body });

export async function createdCase(
  h: Harness,
  cookie: string,
  moduleId: string,
  change: Record<string, unknown> = {},
): Promise<string> {
  const response = await postCase(h, cookie, moduleId, caseInput(change));
  expect(response.status).toBe(201);
  return (response.body as unknown as { id: string }).id;
}

export const putCase = (h: Harness, cookie: string, id: string, body: unknown) =>
  h.call(`/api/cases/${id}`, { method: "PUT", cookie, body });

export async function savedCase(
  h: Harness,
  cookie: string,
  id: string,
  change: Record<string, unknown> = {},
): Promise<void> {
  expect((await putCase(h, cookie, id, caseInput(change))).status).toBe(204);
}

export const staffList = (h: Harness, cookie: string, moduleId: string) =>
  h.call(`/api/modules/${moduleId}/cases/manage`, { cookie });

export async function staffListOf(
  h: Harness,
  cookie: string,
  moduleId: string,
): Promise<CaseStaffList> {
  const response = await staffList(h, cookie, moduleId);
  expect(response.status).toBe(200);
  return response.body as unknown as CaseStaffList;
}

export const staffDetail = (h: Harness, cookie: string, id: string) =>
  h.call(`/api/cases/${id}/manage`, { cookie });

export async function staffDetailOf(h: Harness, cookie: string, id: string): Promise<CaseDetail> {
  const response = await staffDetail(h, cookie, id);
  expect(response.status).toBe(200);
  return response.body as unknown as CaseDetail;
}

export const residentList = (h: Harness, cookie: string, moduleId: string) =>
  h.call(`/api/modules/${moduleId}/cases`, { cookie });

export async function residentListOf(
  h: Harness,
  cookie: string,
  moduleId: string,
): Promise<CaseList> {
  const response = await residentList(h, cookie, moduleId);
  expect(response.status).toBe(200);
  return response.body as unknown as CaseList;
}

export const residentCase = (h: Harness, cookie: string, id: string) =>
  h.call(`/api/cases/${id}`, { cookie });

export async function residentCaseOf(h: Harness, cookie: string, id: string): Promise<CaseView> {
  const response = await residentCase(h, cookie, id);
  expect(response.status).toBe(200);
  return response.body as unknown as CaseView;
}

export const decide = (h: Harness, cookie: string, id: string, version = 1, selected = "B") =>
  h.call(`/api/cases/${id}/decision`, { method: "POST", cookie, body: { version, selected } });

/** Módulo publicado para R1, con un residente de ese curso. */
export async function casesSetup(h: Harness) {
  const s = await bankSetup(h);
  const questions = await addQuestions(h, s.hospital.id, s.moduleId, 2);
  expect((await publish(h, s.admin, s.moduleId)).status).toBe(204);
  const resident = await residentOf(h, s.hospital.id);
  return { ...s, resident, questions };
}

export const decisions = (h: Harness) =>
  h.db.select().from(caseDecision).orderBy(asc(caseDecision.caseVersionId));

/** Casos y versiones, para comprobar que nada cambia. */
export async function casesSnapshot(h: Harness) {
  return [
    await h.db.select().from(clinicalCase).orderBy(asc(clinicalCase.id)),
    await h.db.select().from(clinicalCaseVersion).orderBy(asc(clinicalCaseVersion.id)),
  ];
}
