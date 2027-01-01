// Cubre: RF-CAS-01, RF-CAS-06
import { describe, expect, it } from "vitest";
import { caseDecisionInputSchema, caseInputSchema, sameCaseContent } from "./cases.schema.js";

const input = (change: Record<string, unknown> = {}) => ({
  title: "Caso ficticio",
  body: "Historia inventada.",
  options: ["Decisión 1", "Decisión 2"],
  referenceOption: "A",
  explanation: "Comentario ficticio.",
  imageFileId: null,
  published: false,
  ...change,
});

const ok = (change: Record<string, unknown>) => caseInputSchema.safeParse(input(change)).success;

const issue = (change: Record<string, unknown>) => {
  const result = caseInputSchema.safeParse(input(change));
  const first = result.success ? undefined : result.error.issues[0];
  return first && [first.path.join("."), first.message];
};

const options = (count: number) => Array.from({ length: count }, (_, i) => `Opción ${i}`);

describe("entrada de un caso", () => {
  it("límites de cada texto", () => {
    for (const [field, max] of [
      ["title", 160],
      ["body", 6000],
      ["explanation", 4000],
    ] as const) {
      expect(ok({ [field]: "á".repeat(max) })).toBe(true);
      expect(ok({ [field]: "á".repeat(max + 1) })).toBe(false);
      expect(ok({ [field]: "   " })).toBe(false);
      expect(ok({ [field]: "a\u0000" })).toBe(false);
    }
    expect(ok({ options: ["a".repeat(500), "b"] })).toBe(true);
    expect(ok({ options: ["a".repeat(501), "b"] })).toBe(false);
    expect(ok({ options: ["a", " "] })).toBe(false);
  });

  it("entre 2 y 6 opciones distintas", () => {
    expect(ok({ options: options(1) })).toBe(false);
    expect(ok({ options: options(6) })).toBe(true);
    expect(ok({ options: options(7) })).toBe(false);
    expect(issue({ options: ["una  opción", "una opción"] })).toEqual([
      "options",
      "Las opciones deben ser distintas.",
    ]);
  });

  it("la referencia es una de las opciones", () => {
    for (const referenceOption of ["C", "", "Z"]) {
      expect(issue({ referenceOption })).toEqual([
        "referenceOption",
        "Marca como referencia una de las opciones.",
      ]);
    }
  });

  it("imagen, estado y campos de más", () => {
    expect(ok({ imageFileId: "no-es-uuid" })).toBe(false);
    expect(ok({ published: "sí" })).toBe(false);
    expect(ok({ correct: "A" })).toBe(false);
  });
});

describe("sameCaseContent", () => {
  const base = caseInputSchema.parse(input());

  it("no mira el estado de publicación", () => {
    const published = { ...base, published: true };
    expect(sameCaseContent(base, published)).toBe(true);
    // Tras normalizar, los saltos y espacios sobrantes no cuentan.
    expect(sameCaseContent(base, caseInputSchema.parse(input({ body: " Historia inventada.\r\n" }))))
      .toBe(true);
  });

  it("cualquiera de los seis campos lo cambia", () => {
    for (const change of [
      { title: "Otro" },
      { body: "Otra" },
      { options: ["Decisión 2", "Decisión 1"] },
      { options: ["Decisión 1", "Decisión 2", "Decisión 3"] },
      { referenceOption: "B" },
      { explanation: "Otra" },
      { imageFileId: "00000000-0000-4000-8000-000000000000" },
    ]) {
      expect(sameCaseContent(base, caseInputSchema.parse(input(change)))).toBe(false);
    }
  });
});

describe("decisión", () => {
  it("versión positiva y letra", () => {
    expect(caseDecisionInputSchema.safeParse({ version: 1, selected: "B" }).success).toBe(true);
    for (const body of [
      { version: 0, selected: "B" },
      { version: 1.5, selected: "B" },
      { version: 1, selected: "G" },
      { selected: "B" },
    ]) {
      expect(caseDecisionInputSchema.safeParse(body).success).toBe(false);
    }
  });
});
