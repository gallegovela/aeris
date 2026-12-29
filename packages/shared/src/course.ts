// Promoción de curso por aniversario de incorporación (RF-REG-05).
const LAST_COURSE = 5;

/**
 * `course` es el curso en la fecha de incorporación. Un 29-02 cumple años el
 * 01-03 en los años no bisiestos (lo da la comparación de `MM-DD`).
 */
export function currentCourse(course: number, joinDate: string | null, today: string): number {
  if (joinDate === null) return course;
  const years = Number(today.slice(0, 4)) - Number(joinDate.slice(0, 4));
  const anniversaries = today.slice(5) >= joinDate.slice(5) ? years : years - 1;
  return Math.min(LAST_COURSE, course + Math.max(0, anniversaries));
}
