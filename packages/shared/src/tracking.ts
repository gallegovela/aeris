// Cálculo puro de «Mi progreso», «Seguimiento» y las cifras de Inicio que salen
// de él (RF-SEG-01 a 04, 09 y 11). El avance cuenta preguntas confirmadas.
import { isAssigned } from "./modules.js";
import { paceState, type PaceState, progressPercent } from "./pace.js";
import type {
  ProgressRow,
  TrackingQuery,
  TrackingResponse,
  TrackingRow,
} from "./tracking.schema.js";

export type Figures = Pick<
  TrackingRow,
  "done" | "total" | "percent" | "state" | "missingForPace" | "missingToComplete"
>;

export function figuresOf(input: {
  done: number;
  total: number;
  startDate: string | null;
  dueDate: string | null;
  today: string;
}): Figures {
  const { done, total, today } = input;
  const { state, missingForPace, missingToComplete } = paceState({
    done,
    total,
    start: input.startDate,
    due: input.dueDate,
    today,
  });
  return {
    done,
    total,
    percent: progressPercent(done, total),
    state,
    missingForPace,
    missingToComplete,
  };
}

export type TrackedModule = {
  id: string;
  name: string;
  itineraryId: string;
  startDate: string | null;
  dueDate: string | null;
  published: boolean;
  mandatory: boolean;
  courseIds: readonly string[];
  residentIds: readonly string[];
  total: number;
};

export type TrackedResident = {
  membershipId: string;
  alias: string;
  /** Como residente, con el curso actual. */
  courses: readonly { itineraryId: string; courseId: string; courseName: string }[];
};

export type ConfirmationCount = { membershipId: string; moduleId: string; done: number };

const byText = (a: string, b: string) => a.localeCompare(b, "es");

/** Una fila por residente y módulo obligatorio publicado, por alias y catálogo. */
export function buildTrackingRows(input: {
  /** En orden de catálogo. */
  modules: readonly TrackedModule[];
  /** Solo membresías activas. */
  residents: readonly TrackedResident[];
  /** Su presencia es «empezado», aunque `done` sea 0. */
  counts: readonly ConfirmationCount[];
  /** `null`: todo el hospital. */
  courseIds: readonly string[] | null;
  today: string;
}): TrackingRow[] {
  const { courseIds, today } = input;
  const done = new Map(
    input.counts.map((item) => [`${item.membershipId} ${item.moduleId}`, item.done]),
  );
  const modules = input.modules.filter((module) => module.published && module.mandatory);

  return [...input.residents]
    .sort((a, b) => byText(a.alias, b.alias))
    .flatMap(({ membershipId, alias, courses }) => {
      const resident = { membershipId, courseIds: courses.map((course) => course.courseId) };
      return modules.flatMap((module) => {
        // Quien está en dos itinerarios no se mezcla: manda el del módulo.
        const course = courses.find((item) => item.itineraryId === module.itineraryId);
        if (!course) return [];
        const confirmed = done.get(`${membershipId} ${module.id}`);
        if (!isAssigned(module, resident, confirmed !== undefined)) return [];
        if (courseIds !== null && !courseIds.includes(course.courseId)) return [];
        const { startDate, dueDate, total } = module;
        return [
          {
            membershipId,
            alias,
            moduleId: module.id,
            moduleName: module.name,
            courseName: course.courseName,
            startDate,
            dueDate,
            ...figuresOf({ done: confirmed ?? 0, total, startDate, dueDate, today }),
          },
        ];
      });
    });
}

/** «Retrasos»: con retraso y fuera de plazo. */
export const isBehind = (state: PaceState): boolean => state === "behind" || state === "overdue";

export function filterTracking(
  rows: readonly TrackingRow[],
  query: TrackingQuery,
): TrackingRow[] {
  const { moduleId, membershipId, onlyBehind } = query;
  return rows.filter(
    (row) =>
      (moduleId === undefined || row.moduleId === moduleId) &&
      (membershipId === undefined || row.membershipId === membershipId) &&
      (onlyBehind !== "true" || isBehind(row.state)),
  );
}

/** Opciones de los filtros: se calculan con las filas sin filtrar. */
export function trackingOptions(
  rows: readonly TrackingRow[],
): Pick<TrackingResponse, "modules" | "residents"> {
  const modules = new Map(rows.map((row) => [row.moduleId, row.moduleName]));
  const residents = new Map(rows.map((row) => [row.membershipId, row.alias]));
  return {
    modules: [...modules]
      .map(([moduleId, moduleName]) => ({ moduleId, moduleName }))
      .sort((a, b) => byText(a.moduleName, b.moduleName)),
    residents: [...residents]
      .map(([membershipId, alias]) => ({ membershipId, alias }))
      .sort((a, b) => byText(a.alias, b.alias)),
  };
}

/** «Avance» y «Atención» del tutor. */
export function trackingSummary(rows: readonly TrackingRow[]): {
  progress: { done: number; total: number };
  residentsAtRisk: number;
} {
  return {
    progress: {
      done: rows.reduce((sum, row) => sum + row.done, 0),
      total: rows.reduce((sum, row) => sum + row.total, 0),
    },
    residentsAtRisk: new Set(
      rows.filter((row) => isBehind(row.state)).map((row) => row.membershipId),
    ).size,
  };
}

/** Sin fecha, al final; a igualdad se conserva el orden recibido. */
const byDueDate = (a: ProgressRow, b: ProgressRow): number => {
  if (a.dueDate === b.dueDate) return 0;
  if (a.dueDate === null) return 1;
  if (b.dueDate === null) return -1;
  return a.dueDate < b.dueDate ? -1 : 1;
};

/** «Continuar estudiando»: sin completar, con la fecha límite más antigua. */
export function nextToStudy(rows: readonly ProgressRow[]): ProgressRow | null {
  const open = rows.filter((row) => row.total > 0 && row.state !== "completed");
  return open.sort(byDueDate)[0] ?? null;
}

/** «Fecha límite»: la más próxima entre los sin completar y no vencidos. */
export function nextDue(rows: readonly ProgressRow[]): ProgressRow | null {
  const open = rows.filter(
    (row) =>
      row.total > 0 &&
      row.dueDate !== null &&
      row.state !== "completed" &&
      row.state !== "overdue",
  );
  return open.sort(byDueDate)[0] ?? null;
}

export const STATE_LABELS: Record<PaceState, string> = {
  completed: "Completado",
  on_track: "Al día",
  behind: "Con retraso",
  overdue: "Fuera de plazo",
  no_pace: "Sin ritmo",
};
