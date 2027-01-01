// Funciones puras del mapa de estudio (RF-PRA-04 y 06).
import type { StudyMapItem } from "./practice.schema.js";

export type StudyFilter = "all" | "favorite" | "doubtful" | "failed";

export function firstPending(items: readonly StudyMapItem[]): string | null {
  return items.find((item) => item.status === "pending")?.questionId ?? null;
}

/** El cursor si sigue en el mapa; si no, la primera pendiente; si no, la primera; sin elementos, null. */
export function resumeQuestionId(
  items: readonly StudyMapItem[],
  cursor: string | null,
): string | null {
  if (items.some((item) => item.questionId === cursor)) return cursor;
  return firstPending(items) ?? items[0]?.questionId ?? null;
}

export function filterStudyMap(
  items: readonly StudyMapItem[],
  filter: StudyFilter,
): StudyMapItem[] {
  return items.filter((item) => {
    if (filter === "favorite") return item.favorite;
    if (filter === "doubtful") return item.doubtful;
    if (filter === "failed") return item.status === "ko";
    return true;
  });
}
