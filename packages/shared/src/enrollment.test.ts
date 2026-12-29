import { describe, expect, it } from "vitest";
import {
  type Enrollment,
  enrollmentConflict,
  type EnrollmentRole,
  validateGrant,
} from "./enrollment.js";

const at = (courseId: string, role: EnrollmentRole, itineraryId = "a"): Enrollment => ({
  itineraryId,
  courseId,
  role,
});

// Cubre: CA-CUR-09
describe("conflictos de inscripción", () => {
  const residentR4 = [at("r4", "resident")];

  it("rechaza un segundo curso como residente en el mismo itinerario", () => {
    expect(enrollmentConflict(false, residentR4, at("r1", "resident"))).toBe("resident_twice");
    expect(enrollmentConflict(false, residentR4, at("b1", "resident", "b"))).toBeNull();
  });

  it("rechaza ser tutor del curso en el que se es residente, o dos veces tutor", () => {
    expect(enrollmentConflict(false, residentR4, at("r4", "tutor"))).toBe("same_course");
    expect(enrollmentConflict(false, [at("r1", "tutor")], at("r1", "tutor"))).toBe("same_course");
    expect(enrollmentConflict(false, [at("r1", "tutor")], at("r1", "resident"))).toBe(
      "same_course",
    );
  });

  it("admite residente de R4 y tutor de R1", () => {
    expect(enrollmentConflict(false, residentR4, at("r1", "tutor"))).toBeNull();
  });

  it("un administrador puede ser tutor pero no residente", () => {
    expect(enrollmentConflict(true, [], at("r1", "resident"))).toBe("admin_resident");
    expect(enrollmentConflict(true, [], at("r1", "tutor"))).toBeNull();
  });
});

// Cubre: CA-CUR-08
describe("concesión de una invitación", () => {
  it("vale si concede algo y no hay conflictos", () => {
    expect(validateGrant({ admin: true, courses: [] })).toBe(true);
    expect(validateGrant({ admin: true, courses: [at("r1", "tutor")] })).toBe(true);
    expect(
      validateGrant({ admin: false, courses: [at("r4", "resident"), at("r1", "tutor")] }),
    ).toBe(true);
  });

  it("no vale vacía, repetida ni en conflicto", () => {
    expect(validateGrant({ admin: false, courses: [] })).toBe(false);
    expect(validateGrant({ admin: true, courses: [at("r1", "resident")] })).toBe(false);
    expect(validateGrant({ admin: false, courses: [at("r1", "tutor"), at("r1", "tutor")] })).toBe(
      false,
    );
    expect(
      validateGrant({ admin: false, courses: [at("r1", "resident"), at("r2", "resident")] }),
    ).toBe(false);
  });
});
