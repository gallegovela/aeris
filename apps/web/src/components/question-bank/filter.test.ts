// Cubre: CA-BNK-16
import type { QuestionRow } from "@aeris/shared";
import { describe, expect, it } from "vitest";
import { bankSummary, filterQuestions } from "./filter";

const row = (position: number, topic: string, stem: string): QuestionRow => ({
  id: String(position),
  position,
  topic,
  stem,
  version: 1,
  hasImage: false,
});

const ROWS = [
  row(1, "Apendicitis", "Signo ficticio de exploración"),
  row(2, "Colecistitis", "Año de la técnica"),
  row(3, "Apendicitis", "Otra cuestión"),
];

const positions = (query: string, topic = "") =>
  filterQuestions(ROWS, { query, topic }).map((r) => r.position);

describe("filterQuestions", () => {
  it("sin filtros devuelve todas", () => {
    expect(positions("")).toEqual([1, 2, 3]);
  });

  it("busca por número, tema y enunciado sin mayúsculas ni acentos", () => {
    expect(positions("2")).toEqual([2]);
    expect(positions("APENDI")).toEqual([1, 3]);
    expect(positions("exploracion")).toEqual([1]);
    expect(positions("año")).toEqual([2]);
    expect(positions("ano")).toEqual([]);
  });

  it("filtra por tema y combina con la búsqueda", () => {
    expect(positions("", "Apendicitis")).toEqual([1, 3]);
    expect(positions("otra", "Apendicitis")).toEqual([3]);
    expect(positions("otra", "Colecistitis")).toEqual([]);
  });
});

describe("bankSummary", () => {
  it("cuenta preguntas y temas, en singular y plural", () => {
    expect(bankSummary(ROWS)).toBe("3 preguntas · 2 temas");
    expect(bankSummary(ROWS.slice(0, 1))).toBe("1 pregunta · 1 tema");
    expect(bankSummary([])).toBe("0 preguntas · 0 temas");
  });
});
