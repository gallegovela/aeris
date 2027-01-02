import { describe, expect, it } from "vitest";
import {
  buildTrackingRows,
  figuresOf,
  filterTracking,
  nextDue,
  nextToStudy,
  type TrackedModule,
  type TrackedResident,
  trackingOptions,
  trackingSummary,
} from "./tracking.js";
import { type ProgressRow, progressRowSchema, trackingRowSchema } from "./tracking.schema.js";

const uuid = (n: number) => `00000000-0000-7000-8000-${String(n).padStart(12, "0")}`;

// 100 días: a mitad de plazo el día 50.
const DATES = { startDate: "2026-01-01", dueDate: "2026-04-11" };
const HALF = "2026-02-20";
const AFTER = "2026-04-12";

const module = (over: Partial<TrackedModule> = {}): TrackedModule => ({
  id: uuid(1),
  name: "Módulo ficticio",
  itineraryId: "i",
  ...DATES,
  published: true,
  mandatory: true,
  courseIds: ["r1"],
  residentIds: [],
  total: 300,
  ...over,
});

const resident = (n: number, alias: string, courseId = "r1"): TrackedResident => ({
  membershipId: uuid(100 + n),
  alias,
  courses: [{ itineraryId: "i", courseId, courseName: courseId.toUpperCase() }],
});

const rows = (
  i: Partial<Parameters<typeof buildTrackingRows>[0]> = {},
): ReturnType<typeof buildTrackingRows> =>
  buildTrackingRows({
    modules: [module()],
    residents: [resident(1, "Alfa")],
    counts: [],
    courseIds: null,
    today: HALF,
    ...i,
  });

const progressRow = (n: number, over: Partial<ProgressRow> = {}): ProgressRow => ({
  moduleId: uuid(n),
  moduleName: `Módulo ${n}`,
  courseName: "R1",
  itineraryName: "Itinerario ficticio",
  startDate: null,
  dueDate: null,
  done: 0,
  total: 10,
  percent: 0,
  state: "no_pace",
  missingForPace: 0,
  missingToComplete: 10,
  ...over,
});

// Cubre: CA-SEG-01, CA-SEG-02, CA-SEG-03
describe("escenario del cliente", () => {
  const at = (done: number, today: string) =>
    figuresOf({ done, total: 300, ...DATES, today });

  it("120 de 300 a mitad de plazo: 40 %, con retraso y faltan 30", () => {
    expect(at(120, HALF)).toEqual({
      done: 120,
      total: 300,
      percent: 40,
      state: "behind",
      missingForPace: 30,
      missingToComplete: 180,
    });
  });

  it("150 de 300: 50 % y al día; revisar no suma porque solo cuentan confirmadas", () => {
    expect(at(150, HALF)).toMatchObject({ percent: 50, state: "on_track", missingForPace: 0 });
    const counts = [{ membershipId: uuid(101), moduleId: uuid(1), done: 150 }];
    expect(rows({ counts })).toMatchObject([{ done: 150, percent: 50, state: "on_track" }]);
  });

  it("tras el límite: fuera de plazo hasta completar", () => {
    expect(at(275, AFTER).state).toBe("overdue");
    expect(at(300, AFTER)).toMatchObject({ state: "completed", percent: 100 });
  });
});

describe("filas del seguimiento", () => {
  // Cubre: CA-SEG-06, CA-SEG-16
  it("solo obligatorios publicados y asignados, con el contrato estricto", () => {
    const found = rows({
      modules: [
        module(),
        module({ id: uuid(2), mandatory: false }),
        module({ id: uuid(3), published: false }),
        module({ id: uuid(4), courseIds: ["r2"] }),
        module({ id: uuid(5), itineraryId: "otro" }),
      ],
      residents: [resident(1, "Alfa"), { membershipId: uuid(102), alias: "Docente", courses: [] }],
    });
    expect(found.map((row) => [row.alias, row.moduleId])).toEqual([["Alfa", uuid(1)]]);
    expect(trackingRowSchema.parse(found[0])).toEqual(found[0]);
  });

  it("asignación individual o empezado, aunque no queden hechas vigentes", () => {
    const other = module({ courseIds: ["r2"] });
    expect(rows({ modules: [{ ...other, residentIds: [uuid(101)] }] })).toHaveLength(1);
    const counts = [{ membershipId: uuid(101), moduleId: uuid(1), done: 0 }];
    expect(rows({ modules: [other], counts })).toMatchObject([{ done: 0 }]);
  });

  // Cubre: CA-SEG-12
  it("alcance por curso, orden por alias y catálogo", () => {
    const input = {
      modules: [module({ courseIds: ["r1", "r2"] }), module({ id: uuid(2), name: "Abdomen" })],
      residents: [resident(2, "Beta", "r2"), resident(1, "Álamo")],
    };
    expect(rows(input).map((row) => `${row.alias} ${row.moduleName}`)).toEqual([
      "Álamo Módulo ficticio",
      "Álamo Abdomen",
      "Beta Módulo ficticio",
    ]);
    const mine = rows({ ...input, courseIds: ["r2"] });
    expect(mine.map((row) => [row.alias, row.courseName])).toEqual([["Beta", "R2"]]);
    expect(trackingOptions(rows(input))).toEqual({
      modules: [
        { moduleId: uuid(2), moduleName: "Abdomen" },
        { moduleId: uuid(1), moduleName: "Módulo ficticio" },
      ],
      residents: [
        { membershipId: uuid(101), alias: "Álamo" },
        { membershipId: uuid(102), alias: "Beta" },
      ],
    });
  });
});

const sample = rows({
  modules: [module(), module({ id: uuid(2), name: "Otro" })],
  residents: [resident(1, "Alfa"), resident(2, "Beta"), resident(3, "Gamma")],
  counts: [
    { membershipId: uuid(101), moduleId: uuid(1), done: 300 },
    { membershipId: uuid(101), moduleId: uuid(2), done: 200 },
    { membershipId: uuid(102), moduleId: uuid(1), done: 10 },
  ],
});

// Cubre: CA-SEG-07
it("solo retrasos: únicamente con retraso y fuera de plazo, combinable", () => {
  const behind = filterTracking(sample, { onlyBehind: "true" });
  expect(behind.map((row) => row.alias)).toEqual(["Beta", "Beta", "Gamma", "Gamma"]);
  expect(behind.every((row) => row.state === "behind")).toBe(true);
  expect(filterTracking(sample, { onlyBehind: "false" })).toHaveLength(6);
  expect(
    filterTracking(sample, { onlyBehind: "true", membershipId: uuid(102), moduleId: uuid(2) }),
  ).toHaveLength(1);
  expect(filterTracking(sample, { moduleId: uuid(9) })).toEqual([]);
});

// Cubre: CA-SEG-14
it("avance y atención: suma de las filas y residentes distintos con retraso", () => {
  expect(trackingSummary(sample)).toEqual({
    progress: { done: 510, total: 1800 },
    residentsAtRisk: 2,
  });
  expect(trackingSummary([])).toEqual({ progress: { done: 0, total: 0 }, residentsAtRisk: 0 });
});

// Cubre: CA-SEG-18
it("continuar y fecha límite: la más antigua sin completar y la próxima sin vencer", () => {
  const done = progressRow(1, { dueDate: "2026-01-01", state: "completed" });
  const empty = progressRow(2, { dueDate: "2026-01-02", total: 0 });
  const undated = progressRow(3);
  const later = progressRow(4, { dueDate: "2026-09-01", state: "on_track" });
  const overdue = progressRow(5, { dueDate: "2026-02-01", state: "overdue" });
  const soon = progressRow(6, { dueDate: "2026-07-01", state: "behind" });
  const tie = progressRow(7, { dueDate: "2026-07-01", state: "behind" });
  const all = [done, empty, undated, later, overdue, soon, tie];

  expect(nextToStudy(all)).toBe(overdue);
  expect(nextDue(all)).toBe(soon);
  expect(nextToStudy([undated, later])).toBe(later);
  expect(nextToStudy([done, empty, undated])).toBe(undated);
  expect(nextToStudy([done, empty])).toBeNull();
  expect(nextDue([done, empty, undated, overdue])).toBeNull();
  expect(progressRowSchema.parse(soon)).toEqual(soon);
});
