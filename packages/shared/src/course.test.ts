import { describe, expect, it } from "vitest";
import { currentCourse } from "./course.js";

// Cubre: RF-REG-05 (CA-AUT-05)
describe("curso actual", () => {
  it("sube en cada aniversario de la incorporación", () => {
    expect(currentCourse(1, "2024-05-20", "2025-05-19")).toBe(1);
    expect(currentCourse(1, "2024-05-20", "2025-05-20")).toBe(2);
    expect(currentCourse(1, "2024-05-20", "2026-06-01")).toBe(3);
  });

  it("no pasa de R5 ni resta", () => {
    expect(currentCourse(3, "2015-05-20", "2026-06-01")).toBe(5);
    expect(currentCourse(2, "2027-05-20", "2026-06-01")).toBe(2);
  });

  it("sin fecha de incorporación no cambia", () => {
    expect(currentCourse(2, null, "2026-06-01")).toBe(2);
  });

  it("un 29-02 cumple el 01-03 en años no bisiestos", () => {
    expect(currentCourse(1, "2024-02-29", "2025-02-28")).toBe(1);
    expect(currentCourse(1, "2024-02-29", "2025-03-01")).toBe(2);
    expect(currentCourse(1, "2024-02-29", "2028-02-29")).toBe(5);
  });
});
