import { describe, expect, it } from "vitest";
import { addDays, daysBetween, endOfDayMadrid, madridToday, madridYear } from "./dates.js";

// Cubre: CA-DSH-02
describe("addDays", () => {
  it("suma y resta días de calendario, cruzando meses, años y cambios de hora", () => {
    expect(addDays("2026-06-15", -6)).toBe("2026-06-09");
    expect(addDays("2026-01-01", -1)).toBe("2025-12-31");
    expect(addDays("2028-02-28", 1)).toBe("2028-02-29");
    expect(addDays("2026-03-28", 2)).toBe("2026-03-30");
    expect(addDays("2026-10-24", 2)).toBe("2026-10-26");
    expect(addDays("2026-06-15", 0)).toBe("2026-06-15");
  });

  it("rechaza fechas que no existen", () => {
    expect(() => addDays("2026-02-30", 1)).toThrow(RangeError);
  });
});

// Cubre: CA-REG-01
describe("fechas Europe/Madrid", () => {
  it("el 2026-03-29 (cambio a horario de verano) termina a las 21:59:59.999Z", () => {
    expect(endOfDayMadrid("2026-03-29").toISOString()).toBe("2026-03-29T21:59:59.999Z");
    expect(daysBetween("2026-03-28", "2026-03-30")).toBe(2);
  });

  it("el 2026-10-25 (cambio a horario de invierno) termina a las 22:59:59.999Z", () => {
    expect(endOfDayMadrid("2026-10-25").toISOString()).toBe("2026-10-25T22:59:59.999Z");
    expect(daysBetween("2026-10-24", "2026-10-26")).toBe(2);
  });

  it("aplica el límite 2026/2027 en hora de Madrid", () => {
    expect(madridYear(new Date("2026-12-31T22:30:00Z"))).toBe(2026);
    expect(madridYear(new Date("2026-12-31T23:30:00Z"))).toBe(2027);
    expect(madridToday(new Date("2026-12-31T22:30:00Z"))).toBe("2026-12-31");
    expect(madridToday(new Date("2026-12-31T23:30:00Z"))).toBe("2027-01-01");
  });

  it("admite diferencias negativas y rechaza fechas que no existen", () => {
    expect(daysBetween("2026-01-10", "2026-01-01")).toBe(-9);
    for (const bad of ["2026-02-30", "2026-13-01", "26-01-01", ""]) {
      expect(() => daysBetween(bad, "2026-01-01")).toThrow(RangeError);
      expect(() => endOfDayMadrid(bad)).toThrow(RangeError);
    }
  });
});
