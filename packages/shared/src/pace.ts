// Avance, ritmo y estado de un módulo (RF-REG-03).
import { daysBetween } from "./dates.js";

export type PaceState = "completed" | "on_track" | "behind" | "overdue" | "no_pace";

export function progressPercent(done: number, total: number): number {
  if (total <= 0) return 0;
  return Math.min(100, Math.floor((done * 100) / total));
}

/** Preguntas que deberían llevarse hechas hoy, o `null` si faltan fechas. */
export function expected(
  total: number,
  start: string | null,
  due: string | null,
  today: string,
): number | null {
  if (start === null || due === null) return null;
  const length = daysBetween(start, due);
  if (length < 0) throw new RangeError("La fecha límite es anterior a la de inicio");
  const elapsed = daysBetween(start, today);
  if (length === 0) return elapsed < 0 ? 0 : total;
  return Math.min(total, Math.max(0, Math.floor((total * elapsed) / length)));
}

export function paceState(i: {
  done: number;
  total: number;
  start: string | null;
  due: string | null;
  today: string;
}): { state: PaceState; expected: number | null; missingForPace: number; missingToComplete: number } {
  const target = expected(i.total, i.start, i.due, i.today);
  const state = ((): PaceState => {
    if (i.total === 0) return "no_pace";
    if (i.done >= i.total) return "completed";
    if (i.due !== null && daysBetween(i.due, i.today) > 0) return "overdue";
    if (target === null) return "no_pace";
    return i.done >= target ? "on_track" : "behind";
  })();

  return {
    state,
    expected: target,
    missingForPace: state === "behind" && target !== null ? target - i.done : 0,
    missingToComplete: Math.max(i.total - i.done, 0),
  };
}
