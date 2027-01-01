// Logros en los tests de integración: entorno con almacén en memoria y llamadas.
import { countValidatedAchievements } from "@aeris/db";
import type { AchievementReviewList, MyAchievements } from "@aeris/shared";
import { expect } from "vitest";
import { createMemoryStorage, type FileStorage } from "../../src/files/storage.js";
import { type Harness, uniqueEmail, withAuth } from "./auth.js";
import { staffed } from "./courses.js";
import { TEST_KEY } from "./files-app.js";
import { pdfFile, uploadForm } from "./files.js";

/** `withAuth` con almacén y clave de cifrado. El reloj de partida es 2026-06-15. */
export const withAchievements = (
  fn: (h: Harness) => Promise<void>,
  storage: FileStorage = createMemoryStorage(),
) => withAuth(fn, { files: { storage, encryptionKey: TEST_KEY } });

/** Miembro nuevo con sesión. */
export async function signedMember(
  h: Harness,
  hospitalId: string,
  options: Parameters<Harness["addMember"]>[2] = { resident: "R1" },
) {
  const email = uniqueEmail("miembro");
  const member = await h.addMember(hospitalId, email, options);
  return { ...member, email, cookie: await h.signIn(email) };
}

/** Valme con administrador, tutor de R1 y R2 y un residente de R1. */
export async function achievementsSetup(h: Harness) {
  const s = await staffed(h);
  const resident = await signedMember(h, s.hospital.id);
  return { ...s, resident };
}

export async function uploadedProof(h: Harness, cookie: string): Promise<string> {
  const form = uploadForm(pdfFile(), {}, "justificante.pdf");
  const response = await h.upload("/api/files/proofs", cookie, form);
  expect(response.status).toBe(201);
  return (response.body as unknown as { id: string }).id;
}

export const achievementInput = (proofFileId: string, change: Record<string, unknown> = {}) => ({
  category: "congress",
  title: "Comunicación de prueba",
  doneOn: "2026-03-10",
  description: "",
  proofFileId,
  ...change,
});

export const postAchievement = (h: Harness, cookie: string, body: unknown) =>
  h.call("/api/achievements", { method: "POST", cookie, body });

export const putAchievement = (h: Harness, cookie: string, id: string, body: unknown) =>
  h.call(`/api/achievements/${id}`, { method: "PUT", cookie, body });

export const deleteAchievement = (h: Harness, cookie: string, id: string) =>
  h.call(`/api/achievements/${id}`, { method: "DELETE", cookie });

/** Registra un logro con un justificante nuevo. */
export async function createdAchievement(
  h: Harness,
  cookie: string,
  change: Record<string, unknown> = {},
) {
  const proofFileId = await uploadedProof(h, cookie);
  const response = await postAchievement(h, cookie, achievementInput(proofFileId, change));
  expect(response.status).toBe(201);
  return { id: (response.body as unknown as { id: string }).id, proofFileId };
}

export async function mineOf(h: Harness, cookie: string, year?: number): Promise<MyAchievements> {
  const query = year === undefined ? "" : `?year=${year}`;
  const response = await h.call(`/api/achievements${query}`, { cookie });
  expect(response.status).toBe(200);
  return response.body as unknown as MyAchievements;
}

export const queue = (h: Harness, cookie: string, year?: number) =>
  h.call(`/api/achievements/review${year === undefined ? "" : `?year=${year}`}`, { cookie });

export async function queueOf(
  h: Harness,
  cookie: string,
  year?: number,
): Promise<AchievementReviewList> {
  const response = await queue(h, cookie, year);
  expect(response.status).toBe(200);
  return response.body as unknown as AchievementReviewList;
}

export const review = (h: Harness, cookie: string, id: string, body: unknown) =>
  h.call(`/api/achievements/${id}/review`, { method: "POST", cookie, body });

export const validation = (revision = 1) => ({ decision: "validate", revision });

export const returnal = (revision = 1, comment = "Falta el certificado.") => ({
  decision: "return",
  revision,
  comment,
});

export const validatedCounts = (h: Harness, hospitalId: string, year = 2026) =>
  countValidatedAchievements(h.db, hospitalId, year);
