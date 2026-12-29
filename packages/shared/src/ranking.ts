// Puntos y clasificación (RF-REG-04). Los puntos nunca se redondean al calcular.
export type AchievementCategory =
  | "publication"
  | "research"
  | "congress"
  | "course"
  | "clinical_session"
  | "other";

export const ACHIEVEMENT_CATEGORIES: readonly AchievementCategory[] = [
  "publication",
  "research",
  "congress",
  "course",
  "clinical_session",
  "other",
];

export function studyPoints(done: number, total: number, weight: number): number {
  return total <= 0 ? 0 : (done * weight) / total;
}

export function totalPoints(i: {
  study: number;
  counts: Partial<Record<AchievementCategory, number>>;
  weights: Record<AchievementCategory, number>;
}): number {
  return ACHIEVEMENT_CATEGORIES.reduce(
    (sum, category) => sum + (i.counts[category] ?? 0) * i.weights[category],
    i.study,
  );
}

export type RankedRow<T> = T & { position: number };

// Solo absorbe el error binario; no redondea puntos.
const TIE_TOLERANCE = 1e-9;
const tied = (a: number, b: number) => Math.abs(a - b) < TIE_TOLERANCE;

export function rankRows<T extends { alias: string; total: number }>(
  rows: readonly T[],
): RankedRow<T>[] {
  const sorted = [...rows].sort((a, b) =>
    tied(a.total, b.total) ? a.alias.localeCompare(b.alias, "es") : b.total - a.total,
  );
  const ranked: RankedRow<T>[] = [];
  for (const [index, row] of sorted.entries()) {
    const previous = ranked[index - 1];
    const position = previous && tied(previous.total, row.total) ? previous.position : index + 1;
    ranked.push({ ...row, position });
  }
  return ranked;
}

const pointsFormat = new Intl.NumberFormat("es-ES", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

export function formatPoints(value: number): string {
  return pointsFormat.format(value);
}
