// Selección de preguntas y azar de los simulacros (RF-PRA-09 y 20). Funciones puras.
import type { SimulationStatus } from "./attempts.schema.js";
import type { StudyMapItem } from "./practice.schema.js";
import { filterStudyMap } from "./study.js";

/** Temas (vacío = todos) y estado, sobre los datos del estudio guiado. */
export function filterPool<T extends StudyMapItem & { topic: string }>(
  items: readonly T[],
  filter: { topics: readonly string[]; status: SimulationStatus },
): T[] {
  const { topics, status } = filter;
  const ofTopics = items.filter((item) => topics.length === 0 || topics.includes(item.topic));
  if (status === "answered") return ofTopics.filter((item) => item.status !== "pending");
  // `filterStudyMap` devuelve un subconjunto de los mismos elementos.
  return filterStudyMap(ofTopics, status) as T[];
}

/** Fisher-Yates sobre una copia; `randomInt(n)` devuelve un entero en [0, n). */
export function shuffled<T>(items: readonly T[], randomInt: (max: number) => number): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = randomInt(i + 1);
    [copy[i], copy[j]] = [copy[j] as T, copy[i] as T];
  }
  return copy;
}
