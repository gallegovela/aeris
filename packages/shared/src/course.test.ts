import { describe, expect, it } from "vitest";
import { anniversariesSince, courseAtJoin, currentCourse } from "./course.js";

// Cubre: CA-AUT-05
describe("promoción de curso", () => {
  it("un R1 incorporado el 2025-10-01 es R2 el 2026-10-01", () => {
    expect(currentCourse(1, "2025-10-01", "2026-09-30")).toBe(1);
    expect(currentCourse(1, "2025-10-01", "2026-10-01")).toBe(2);
  });
});

// Cubre: CA-AUT-13
describe("curso en la fecha de incorporación", () => {
  it("cuenta los aniversarios sin tope y sin negativos", () => {
    expect(anniversariesSince("2015-05-20", "2026-06-01")).toBe(11);
    expect(anniversariesSince("2027-05-20", "2026-06-01")).toBe(0);
    expect(anniversariesSince("2024-02-29", "2025-02-28")).toBe(0);
    expect(anniversariesSince("2024-02-29", "2025-03-01")).toBe(1);
  });

  it("descuenta los aniversarios del curso indicado", () => {
    expect(courseAtJoin(3, "2024-06-01", "2026-06-01")).toBe(1);
    expect(currentCourse(1, "2024-06-01", "2026-06-01")).toBe(3);
    expect(currentCourse(1, "2024-06-01", "2027-06-01")).toBe(4);
    expect(courseAtJoin(3, null, "2026-06-01")).toBe(3);
    expect(courseAtJoin(3, "2027-06-01", "2026-06-01")).toBe(3);
  });

  it("devuelve null si la fecha no encaja con el curso", () => {
    expect(courseAtJoin(2, "2024-06-01", "2026-06-01")).toBeNull();
  });
});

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
