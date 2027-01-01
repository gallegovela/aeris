// Cubre: CA-BNK-01
import { describe, expect, it } from "vitest";
import { outsideSyllabus, questionInputSchema } from "./questions.schema.js";

const input = (change: Record<string, unknown> = {}) => ({
  topic: "Tema ficticio",
  stem: "Enunciado ficticio",
  options: ["Opción 1", "Opción 2"],
  correct: "A",
  explanation: "Comentario ficticio.",
  reference: "",
  sourceUrl: null,
  imageFileId: null,
  imageUrl: null,
  ...change,
});

const messages = (change: Record<string, unknown>) =>
  questionInputSchema.safeParse(input(change)).error?.issues.map((issue) => issue.message);

describe("questionInputSchema", () => {
  it("recorta los textos y normaliza los saltos de línea", () => {
    const parsed = questionInputSchema.parse(input({ stem: "  uno\r\ndos\rtres  " }));
    expect(parsed.stem).toBe("uno\ndos\ntres");
  });

  it("rechaza una sola opción, siete y sin comentario", () => {
    expect(messages({ options: ["Opción 1"] })).toContain("Pon entre 2 y 6 opciones.");
    expect(messages({ options: ["1", "2", "3", "4", "5", "6", "7"] })).toContain(
      "Pon entre 2 y 6 opciones.",
    );
    expect(messages({ explanation: "   " })).toEqual([
      "El comentario explicativo es obligatorio (máximo 4.000 caracteres).",
    ]);
  });

  it("opciones iguales salvo espacios; las mayúsculas y los acentos distinguen", () => {
    expect(messages({ options: ["una  dos", " una dos"] })).toEqual([
      "Las opciones deben ser distintas.",
    ]);
    expect(messages({ options: ["CA", "Ca", "Cá"] })).toBeUndefined();
  });

  it("la correcta debe ser una de las opciones", () => {
    expect(messages({ correct: "C" })).toEqual(["Marca como correcta una de las opciones."]);
    expect(messages({ correct: "" })).toContain("Marca como correcta una de las opciones.");
  });

  it("imagen subida o enlace, nunca ambas; enlaces solo https", () => {
    expect(
      messages({
        imageFileId: "0190a000-0000-7000-8000-000000000000",
        imageUrl: "https://example.org/a.png",
      }),
    ).toEqual(["Elige una imagen subida o un enlace, no ambos."]);
    expect(messages({ imageUrl: "http://example.org/a.png" })).toEqual([
      "El enlace debe empezar por https://",
    ]);
  });

  it("mide en puntos de código y rechaza el carácter nulo", () => {
    expect(messages({ topic: "😀".repeat(120) })).toBeUndefined();
    expect(messages({ topic: "a".repeat(121) })).toHaveLength(1);
    expect(messages({ stem: "a\u0000b" })).toHaveLength(1);
  });
});

describe("outsideSyllabus", () => {
  it("solo avisa si hay temario y el tema no está", () => {
    expect(outsideSyllabus("Otro", [])).toBe(false);
    expect(outsideSyllabus(" Apendicitis ", ["Apendicitis"])).toBe(false);
    expect(outsideSyllabus("Otro", ["Apendicitis"])).toBe(true);
  });
});
