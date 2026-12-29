import { describe, expect, it } from "vitest";
import { gradeAttempt } from "./grading.js";

const items = (hits: number, blanks: number, misses: number) => [
  ...Array.from({ length: hits }, () => ({ correct: "A", selected: "A" })),
  ...Array.from({ length: blanks }, () => ({ correct: "A", selected: null })),
  ...Array.from({ length: misses }, () => ({ correct: "A", selected: "B" })),
];

// Cubre: CA-REG-07
describe("nota de simulacro", () => {
  it("6 aciertos, 1 en blanco y 3 fallos son un 6,0", () => {
    expect(gradeAttempt(items(6, 1, 3))).toEqual({ correct: 6, total: 10, score: 6 });
  });

  it("redondea a un decimal", () => {
    expect(gradeAttempt(items(2, 0, 1)).score).toBe(6.7);
    expect(gradeAttempt(items(1, 0, 7)).score).toBe(1.3);
  });

  it("sin preguntas la nota es 0", () => {
    expect(gradeAttempt([])).toEqual({ correct: 0, total: 0, score: 0 });
  });
});
