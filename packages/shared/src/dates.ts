// Fechas en Europe/Madrid (RF-REG-02). Los días son cadenas `YYYY-MM-DD`.
import { TZDate } from "@date-fns/tz";

export const TZ = "Europe/Madrid";

const DAY_MS = 86_400_000;

/** Milisegundos UTC de un día de calendario; lanza `RangeError` si no es real. */
function utcDay(date: string): number {
  const time = /^\d{4}-\d{2}-\d{2}$/.test(date) ? Date.parse(`${date}T00:00:00Z`) : Number.NaN;
  if (Number.isNaN(time) || new Date(time).toISOString().slice(0, 10) !== date) {
    throw new RangeError(`Fecha no válida: ${date}`);
  }
  return time;
}

export function madridToday(now: Date): string {
  const local = new TZDate(now.getTime(), TZ);
  const month = String(local.getMonth() + 1).padStart(2, "0");
  const day = String(local.getDate()).padStart(2, "0");
  return `${local.getFullYear()}-${month}-${day}`;
}

export function madridYear(instant: Date): number {
  return new TZDate(instant.getTime(), TZ).getFullYear();
}

/** `b - a` en días de calendario; puede ser negativo. */
export function daysBetween(a: string, b: string): number {
  return (utcDay(b) - utcDay(a)) / DAY_MS;
}

/** Día de calendario `date` + `days` (puede ser negativo). Lanza `RangeError` si `date` no es real. */
export function addDays(date: string, days: number): string {
  return new Date(utcDay(date) + days * DAY_MS).toISOString().slice(0, 10);
}

/** Último instante (23:59:59.999) del día en Madrid. */
export function endOfDayMadrid(date: string): Date {
  const day = new Date(utcDay(date));
  const local = new TZDate(
    day.getUTCFullYear(),
    day.getUTCMonth(),
    day.getUTCDate(),
    23,
    59,
    59,
    999,
    TZ,
  );
  return new Date(local.getTime());
}
