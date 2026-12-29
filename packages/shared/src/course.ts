// Promoción de curso por aniversario de incorporación (RF-REG-05).
const LAST_COURSE = 5;

/**
 * Aniversarios cumplidos (≥ 0, sin tope). Un 29-02 cumple años el 01-03 en los
 * años no bisiestos (lo da la comparación de `MM-DD`). Una fecha futura da 0.
 */
export function anniversariesSince(joinDate: string, today: string): number {
  const years = Number(today.slice(0, 4)) - Number(joinDate.slice(0, 4));
  return Math.max(0, today.slice(5) >= joinDate.slice(5) ? years : years - 1);
}

/** `course` es el curso en la fecha de incorporación. */
export function currentCourse(course: number, joinDate: string | null, today: string): number {
  if (joinDate === null) return course;
  return Math.min(LAST_COURSE, course + anniversariesSince(joinDate, today));
}

/**
 * Curso que había que tener al incorporarse para estar hoy en `current`
 * (RF-AUT-13); `null` si la fecha no encaja con ese curso.
 */
export function courseAtJoin(
  current: number,
  joinDate: string | null,
  today: string,
): number | null {
  if (joinDate === null) return current;
  const course = current - anniversariesSince(joinDate, today);
  return course < 1 ? null : course;
}
