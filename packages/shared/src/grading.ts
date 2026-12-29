// Corrección de simulacros (RF-REG-06): en blanco cuenta como no acertada.
export function gradeAttempt(items: readonly { correct: string; selected: string | null }[]): {
  correct: number;
  total: number;
  score: number;
} {
  const total = items.length;
  const correct = items.filter((item) => item.selected === item.correct).length;
  // Nota sobre 10 con un decimal, mitad hacia arriba.
  const score = total === 0 ? 0 : Math.round((correct * 100) / total) / 10;
  return { correct, total, score };
}
