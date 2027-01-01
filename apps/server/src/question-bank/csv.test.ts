// Cubre: CA-BNK-03, CA-BNK-14, CA-BNK-15
import { DomainError } from "@aeris/shared";
import { describe, expect, it } from "vitest";
import {
  CSV_HEADER,
  type CsvQuestion,
  denormalize,
  formatQuestionCsv,
  neutralize,
  normalizeStem,
  parseQuestionCsv,
} from "./csv.js";

const HEADER = CSV_HEADER.join(",");
const ROW = "Tema,Pregunta,Uno,Dos,,,,,a ,Comentario,,,";

const parse = (text: string) => parseQuestionCsv(Buffer.from(text));

function codeOf(data: Buffer): string {
  try {
    parseQuestionCsv(data);
  } catch (error) {
    if (error instanceof DomainError) return error.code;
    throw error;
  }
  return "";
}

const question: CsvQuestion = {
  topic: "Tema; con separador",
  stem: '=1+1 "entre comillas"\nsegunda línea',
  options: ["+uno", "-dos", "@tres", "'=cuatro", "'normal"],
  correct: "B",
  explanation: "Comentario ficticio.",
  reference: null,
  sourceUrl: "https://example.org/fuente",
  imageFileId: "0190a000-0000-7000-8000-000000000000",
  imageUrl: null,
};

describe("neutralize y denormalize", () => {
  it("son reversibles", () => {
    for (const cell of ["=a", "+a", "-a", "@a", "\ta", "\ra", "'=a", "''+a", "a=b", "'a", ""]) {
      expect(denormalize(neutralize(cell))).toBe(cell);
    }
    expect(neutralize("=a")).toBe("'=a");
    expect(neutralize("a=b")).toBe("a=b");
  });
});

describe("normalizeStem", () => {
  it("ignora mayúsculas, acentos y espacios; la ñ distingue", () => {
    expect(normalizeStem("  ¿QUÉ   técnica, Pingüino? ")).toBe("¿que tecnica, pinguino?");
    expect(normalizeStem("año")).not.toBe(normalizeStem("ano"));
  });
});

describe("parseQuestionCsv", () => {
  it("acepta BOM y `;`", () => {
    const text = `\uFEFF${CSV_HEADER.join(";")}\r\n${ROW.replaceAll(",", ";")}\r\n`;
    const { rows, errors } = parse(text);
    expect(errors).toEqual([]);
    expect(rows).toEqual([
      {
        row: 2,
        input: {
          topic: "Tema",
          stem: "Pregunta",
          options: ["Uno", "Dos"],
          correct: "A",
          explanation: "Comentario",
          reference: "",
          sourceUrl: null,
          imageFileId: null,
          imageUrl: null,
        },
      },
    ]);
  });

  it("admite la cabecera en otro orden, sin mayúsculas y con columnas vacías de más", () => {
    const header = [...CSV_HEADER].reverse().join(",").toLowerCase();
    const row = ROW.split(",").reverse().join(",");
    const { rows, errors } = parse(`${header},\n${row},\n`);
    expect(errors).toEqual([]);
    expect(rows).toHaveLength(1);
  });

  it("da el número de fila de cada error y salta las vacías", () => {
    const { rows, errors } = parse(
      [
        HEADER,
        "",
        "Tema,Hueco,Uno,,Tres,,,,A,Comentario,,,",
        "Tema,Sin comentario,Uno,Dos,,,,,A,,,,",
        "Tema,Imagen,Uno,Dos,,,,,A,Comentario,,,foto.png",
        `${ROW},de más`,
        ",,,,,,,,,,,,",
        ROW,
      ].join("\n"),
    );
    expect(rows.map((r) => r.row)).toEqual([8]);
    expect(errors).toEqual([
      { row: 3, message: "Las opciones deben ser consecutivas desde A." },
      {
        row: 4,
        message:
          "Comentario: El comentario explicativo es obligatorio (máximo 4.000 caracteres).",
      },
      {
        row: 5,
        message: "Imagen debe ser un enlace https:// o una referencia exportada por AERIS.",
      },
      { row: 6, message: "La fila tiene más columnas que la cabecera." },
    ]);
  });

  it("errores de fichero", () => {
    expect(codeOf(Buffer.from([0x54, 0xe9, 0x6d, 0x61]))).toBe("CsvEncoding");
    expect(codeOf(Buffer.from(""))).toBe("CsvInvalid");
    expect(codeOf(Buffer.from(`${HEADER},Otra\n`))).toBe("CsvInvalid");
    expect(codeOf(Buffer.from(`${HEADER},Tema\n`))).toBe("CsvInvalid");
    expect(codeOf(Buffer.from(CSV_HEADER.slice(1).join(",")))).toBe("CsvInvalid");
    expect(codeOf(Buffer.from(`${HEADER}\n"sin cerrar`))).toBe("CsvInvalid");
  });
});

describe("formatQuestionCsv", () => {
  it("escribe BOM, `;`, fórmulas neutralizadas y se lee igual", () => {
    const text = formatQuestionCsv([question]);
    expect(text.startsWith('\uFEFF"Tema";"Pregunta"')).toBe(true);
    expect(text).toContain(`"'=1+1`);
    expect(text).toContain(`"aeris-imagen:${question.imageFileId}"`);

    const { rows, errors } = parse(text);
    expect(errors).toEqual([]);
    expect(rows[0]?.input).toEqual({ ...question, reference: "" });
  });
});
