// Nombres y caducidad de las copias (design.md §Copias y restauración). Funciones puras.

/** Hipótesis Q6, a validar con el DPD. */
export const RETENTION_DAYS = 30;

const DAY_MS = 24 * 60 * 60 * 1000;

/** `YYYYMMDDTHHmmssZ`, en UTC. */
export function snapshotName(now: Date): string {
  return `${now.toISOString().slice(0, 19).replace(/[-:]/g, "")}Z`;
}

export function parseSnapshotName(name: string): Date | null {
  const match = /^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})Z$/.exec(name);
  if (!match) return null;
  const [, year, month, day, hour, minute, second] = match;
  const date = new Date(`${year}-${month}-${day}T${hour}:${minute}:${second}Z`);
  // Rechaza fechas imposibles (30 de febrero).
  return !Number.isNaN(date.getTime()) && snapshotName(date) === name ? date : null;
}

/** Copias de más de 30 días; nunca `keep` ni nombres ajenos. */
export function expiredSnapshots(names: string[], now: Date, keep: string): string[] {
  // Los nombres no tienen milisegundos: se compara con la misma precisión.
  const reference = Math.floor(now.getTime() / 1000) * 1000;
  return names.filter((name) => {
    const date = parseSnapshotName(name);
    return name !== keep && date !== null && reference - date.getTime() > RETENTION_DAYS * DAY_MS;
  });
}
