import { describe, expect, it } from "vitest";
import {
  anniversariesSince,
  courseIdAtJoin,
  type CourseRef,
  currentCourseId,
  invitedCourseId,
  invitedStoredCourseId,
  resolveEnrollments,
} from "./course.js";

/** R1..R5 de un itinerario y un segundo itinerario de dos años, desordenados. */
const courses: CourseRef[] = [
  ...[3, 1, 5, 2, 4].map((n) => ({ id: `r${n}`, itineraryId: "a", position: n })),
  { id: "b2", itineraryId: "b", position: 2 },
  { id: "b1", itineraryId: "b", position: 1 },
];

const current = (courseId: string, joinDate: string | null, today: string) =>
  currentCourseId(courseId, joinDate, courses, today);
const atJoin = (courseId: string, joinDate: string | null, today: string) =>
  courseIdAtJoin(courseId, joinDate, courses, today);

// Cubre: CA-AUT-05
describe("promoción de curso", () => {
  it("un R1 incorporado el 2025-10-01 es R2 el 2026-10-01", () => {
    expect(current("r1", "2025-10-01", "2026-09-30")).toBe("r1");
    expect(current("r1", "2025-10-01", "2026-10-01")).toBe("r2");
  });
});

// Cubre: CA-CUR-02
describe("curso en la fecha de incorporación", () => {
  it("cuenta los aniversarios sin tope y sin negativos", () => {
    expect(anniversariesSince("2015-05-20", "2026-06-01")).toBe(11);
    expect(anniversariesSince("2027-05-20", "2026-06-01")).toBe(0);
    expect(anniversariesSince("2024-02-29", "2025-02-28")).toBe(0);
    expect(anniversariesSince("2024-02-29", "2025-03-01")).toBe(1);
  });

  it("descuenta los aniversarios del curso indicado", () => {
    expect(atJoin("r3", "2024-06-01", "2026-06-01")).toBe("r1");
    expect(current("r1", "2024-06-01", "2026-06-01")).toBe("r3");
    expect(current("r1", "2024-06-01", "2027-06-01")).toBe("r4");
    expect(atJoin("r3", null, "2026-06-01")).toBe("r3");
    expect(atJoin("r3", "2027-06-01", "2026-06-01")).toBe("r3");
  });

  it("devuelve null si la fecha no encaja con el curso", () => {
    expect(atJoin("r2", "2024-06-01", "2026-06-01")).toBeNull();
  });
});

// Cubre: RF-REG-05, CA-CUR-06
describe("curso actual por aniversario", () => {
  it("sube en cada aniversario de la incorporación", () => {
    expect(current("r1", "2024-05-20", "2025-05-19")).toBe("r1");
    expect(current("r1", "2024-05-20", "2025-05-20")).toBe("r2");
    expect(current("r1", "2024-05-20", "2026-06-01")).toBe("r3");
  });

  it("sin fecha de incorporación no cambia y una fecha futura no resta", () => {
    expect(current("r2", null, "2026-06-01")).toBe("r2");
    expect(current("r2", "2027-05-20", "2026-06-01")).toBe("r2");
  });

  it("un 29-02 cumple el 01-03 en años no bisiestos", () => {
    expect(current("r1", "2024-02-29", "2025-02-28")).toBe("r1");
    expect(current("r1", "2024-02-29", "2025-03-01")).toBe("r2");
  });

  it("avanza solo dentro de su itinerario y las de tutor no avanzan", () => {
    expect(
      resolveEnrollments(
        [
          { courseId: "b1", role: "resident", joinDate: "2024-01-01" },
          { courseId: "r1", role: "tutor", joinDate: null },
        ],
        courses,
        "2026-06-01",
      ),
    ).toEqual([
      { itineraryId: "b", courseId: "b2", role: "resident" },
      { itineraryId: "a", courseId: "r1", role: "tutor" },
    ]);
  });

  it("un curso desconocido es un error", () => {
    expect(() => current("x", null, "2026-06-01")).toThrow(RangeError);
  });
});

// Cubre: CA-CUR-24
describe("curso de una invitación", () => {
  const row = (courseId: string, role: "resident" | "tutor" = "resident") => ({
    itineraryId: "a",
    courseId,
    role,
    grantedOn: "2026-06-01",
  });

  it("un aniversario entre invitar y aceptar hace avanzar al residente", () => {
    const item = row("r2");
    expect(invitedStoredCourseId(item, "2025-06-10", courses)).toBe("r2");
    expect(invitedCourseId(item, "2025-06-10", courses, "2026-06-09")).toBe("r2");
    expect(invitedCourseId(item, "2025-06-10", courses, "2026-06-10")).toBe("r3");
  });

  it("guarda el curso de la fecha de incorporación, que no retrocede", () => {
    expect(invitedStoredCourseId(row("r3"), "2024-06-01", courses)).toBe("r1");
    expect(invitedCourseId(row("r3"), "2024-06-01", courses, "2026-06-01")).toBe("r3");
  });

  it("sin fecha, o como tutor, es el curso concedido", () => {
    expect(invitedCourseId(row("r2"), null, courses, "2030-06-01")).toBe("r2");
    expect(invitedStoredCourseId(row("r2", "tutor"), "2020-01-01", courses)).toBe("r2");
    expect(invitedCourseId(row("r2", "tutor"), "2020-01-01", courses, "2030-06-01")).toBe("r2");
  });

  it("una fecha que no encaja deja el curso concedido", () => {
    expect(invitedStoredCourseId(row("r2"), "2020-06-01", courses)).toBe("r2");
  });
});

// Cubre: CA-CUR-10
describe("último curso", () => {
  it("no avanza más allá del último del itinerario", () => {
    expect(current("r5", "2024-05-20", "2026-06-01")).toBe("r5");
    expect(current("r3", "2015-05-20", "2026-06-01")).toBe("r5");
    expect(current("b2", "2015-05-20", "2026-06-01")).toBe("b2");
  });
});
