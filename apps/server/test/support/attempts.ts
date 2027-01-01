// Simulacros en los tests de integración: la aplicación con reloj, llamadas a la API.
import type { Attempt, AttemptConfig, AttemptsResponse } from "@aeris/shared";
import { expect } from "vitest";
import { attempt, attemptItem } from "../../../../packages/db/src/schema/private.js";
import type { Harness } from "./auth.js";

export const attemptConfig = (change: Partial<AttemptConfig> = {}): AttemptConfig => ({
  count: 3,
  topics: [],
  status: "all",
  shuffleOptions: false,
  minutes: 0,
  ...change,
});

export const getSetup = (h: Harness, cookie: string, moduleId: string) =>
  h.call(`/api/modules/${moduleId}/attempts/setup`, { cookie });

export const postAttempt = (
  h: Harness,
  cookie: string,
  moduleId: string,
  change: Partial<AttemptConfig> = {},
) =>
  h.call(`/api/modules/${moduleId}/attempts`, {
    method: "POST",
    cookie,
    body: attemptConfig(change),
  });

export async function createdAttempt(
  h: Harness,
  cookie: string,
  moduleId: string,
  change: Partial<AttemptConfig> = {},
): Promise<Attempt> {
  const response = await postAttempt(h, cookie, moduleId, change);
  expect(response.status).toBe(201);
  return response.body as unknown as Attempt;
}

export const getAttempt = (h: Harness, cookie: string, id: string) =>
  h.call(`/api/attempts/${id}`, { cookie });

export async function attemptOf(h: Harness, cookie: string, id: string): Promise<Attempt> {
  const response = await getAttempt(h, cookie, id);
  expect(response.status).toBe(200);
  return response.body as unknown as Attempt;
}

export async function historyOf(h: Harness, cookie: string): Promise<AttemptsResponse["attempts"]> {
  const response = await h.call("/api/attempts", { cookie });
  expect(response.status).toBe(200);
  return (response.body as unknown as AttemptsResponse).attempts;
}

export const putSelection = (
  h: Harness,
  cookie: string,
  id: string,
  itemId: string,
  selected: string | null,
) =>
  h.call(`/api/attempts/${id}/items/${itemId}`, { method: "PUT", cookie, body: { selected } });

export const submit = (h: Harness, cookie: string, id: string) =>
  h.call(`/api/attempts/${id}/submit`, { method: "POST", cookie });

export async function submitted(h: Harness, cookie: string, id: string): Promise<Attempt> {
  const response = await submit(h, cookie, id);
  expect(response.status).toBe(200);
  return response.body as unknown as Attempt;
}

/** Guarda la misma letra en los ítems indicados. */
export async function answer(
  h: Harness,
  cookie: string,
  target: Attempt,
  letters: (string | null)[],
): Promise<void> {
  for (const [index, letter] of letters.entries()) {
    const itemId = target.items[index]?.itemId ?? "";
    expect((await putSelection(h, cookie, target.id, itemId, letter)).status).toBe(204);
  }
}

export async function attemptRows(h: Harness) {
  return {
    attempts: await h.db.select().from(attempt),
    items: await h.db.select().from(attemptItem),
  };
}

export const NO_ATTEMPTS = { attempts: [], items: [] };
