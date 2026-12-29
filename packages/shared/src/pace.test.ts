import { describe, expect, it } from "vitest";
import { expected, paceState, progressPercent } from "./pace.js";

const plan = { total: 300, start: "2026-01-01", due: "2026-01-11" };

// Cubre: CA-REG-02
describe("cliente", () => {
  const half = "2026-01-06";

  it("con 120 a mitad de plazo va con retraso y le faltan 30", () => {
    expect(paceState({ ...plan, done: 120, today: half })).toEqual({
      state: "behind",
      expected: 150,
      missingForPace: 30,
      missingToComplete: 180,
    });
  });

  it("con 150 a mitad de plazo va al día", () => {
    expect(paceState({ ...plan, done: 150, today: half })).toMatchObject({
      state: "on_track",
      missingForPace: 0,
    });
  });

  it("con 275 tras el límite está fuera de plazo", () => {
    expect(paceState({ ...plan, done: 275, today: "2026-01-12" })).toMatchObject({
      state: "overdue",
      missingForPace: 0,
      missingToComplete: 25,
    });
  });
});

// Cubre: CA-REG-03
describe("bordes", () => {
  const sameDay = { total: 10, start: "2026-01-05", due: "2026-01-05" };

  it("con due == start espera 0 antes y el total desde ese día", () => {
    expect(expected(10, sameDay.start, sameDay.due, "2026-01-04")).toBe(0);
    expect(expected(10, sameDay.start, sameDay.due, "2026-01-05")).toBe(10);
    expect(paceState({ ...sameDay, done: 0, today: "2026-01-04" }).state).toBe("on_track");
    expect(paceState({ ...sameDay, done: 0, today: "2026-01-05" }).state).toBe("behind");
  });

  it("con una sola fecha o ninguna no hay ritmo", () => {
    const today = "2026-01-05";
    for (const dates of [
      { start: "2026-01-01", due: null },
      { start: null, due: "2026-01-10" },
      { start: null, due: null },
    ]) {
      expect(paceState({ ...dates, total: 10, done: 1, today })).toMatchObject({
        state: "no_pace",
        expected: null,
      });
    }
    expect(paceState({ start: null, due: "2026-01-01", total: 10, done: 1, today }).state).toBe(
      "overdue",
    );
  });

  it("con total 0 no divide por cero", () => {
    for (const dates of [sameDay, plan, { start: null, due: null }]) {
      const result = paceState({ ...dates, total: 0, done: 0, today: "2026-01-20" });
      expect(result.state).toBe("no_pace");
      expect(Number.isNaN(result.expected)).toBe(false);
    }
    expect(progressPercent(0, 0)).toBe(0);
  });

  it("completado prevalece sobre el plazo vencido", () => {
    expect(paceState({ ...plan, done: 300, today: "2026-02-01" }).state).toBe("completed");
  });

  it("antes del inicio espera 0 y tras el límite el total", () => {
    expect(expected(300, plan.start, plan.due, "2025-12-01")).toBe(0);
    expect(expected(300, plan.start, plan.due, "2026-03-01")).toBe(300);
  });

  it("rechaza un límite anterior al inicio", () => {
    expect(() => expected(10, "2026-01-02", "2026-01-01", "2026-01-01")).toThrow(RangeError);
  });

  it("el porcentaje se trunca y no pasa de 100", () => {
    expect(progressPercent(299, 300)).toBe(99);
    expect(progressPercent(120, 300)).toBe(40);
    expect(progressPercent(11, 10)).toBe(100);
  });
});
