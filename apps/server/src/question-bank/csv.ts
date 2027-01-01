// CSV del banco de preguntas (RF-BNK-05, 06 y 12). Puro: sin base de datos.
import type { QuestionRecord } from "@aeris/db";
import { DomainError, LETTERS, type QuestionInput, questionInputSchema } from "@aeris/shared";
import { parse } from "csv-parse/sync";
import { stringify } from "csv-stringify/sync";

export const CSV_HEADER = [
  "Tema",
  "Pregunta",
  "A",
  "B",
  "C",
  "D",
  "E",
  "F",
  "Correcta",
  "Comentario",
  "Referencia",
  "Enlace",
  "Imagen",
] as const;
export const IMAGE_REF_PREFIX = "aeris-imagen:";
export const CSV_MAX_BYTES = 2 * 1024 * 1024;

type Column = (typeof CSV_HEADER)[number];

/** Una hoja de cálculo la ejecutaría como fórmula: se le antepone un apóstrofo. */
export function neutralize(cell: string): string {
  return /^'*[=+\-@\t\r]/.test(cell) ? `'${cell}` : cell;
}

export function denormalize(cell: string): string {
  return /^'+[=+\-@\t\r]/.test(cell) ? cell.slice(1) : cell;
}

/** Para comparar enunciados: sin mayúsculas, acentos ni espacios repetidos. La `ñ` distingue. */
export function normalizeStem(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[\u0300\u0301\u0308]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim()
    .normalize("NFC");
}

function recordsOf(data: Buffer): string[][] {
  let text: string;
  try {
    // El decodificador quita el BOM.
    text = new TextDecoder("utf-8", { fatal: true }).decode(data);
  } catch {
    throw new DomainError("CsvEncoding");
  }
  const firstLine = /^[^\r\n]*/.exec(text)?.[0] ?? "";
  const delimiter = firstLine.split(";").length > firstLine.split(",").length ? ";" : ",";
  try {
    return parse(text, {
      delimiter,
      record_delimiter: ["\r\n", "\n", "\r"],
      relax_column_count: true,
    });
  } catch {
    throw new DomainError("CsvInvalid");
  }
}

/** Posición de cada columna; las de nombre vacío y sin datos se ignoran. */
function columnsOf(records: string[][]): Map<Column, number> {
  const [header = [], ...rows] = records;
  const columns = new Map<Column, number>();
  for (const [index, cell] of header.entries()) {
    const name = cell.trim().toLowerCase();
    if (name === "" && rows.every((row) => (row[index] ?? "").trim() === "")) continue;
    const column = CSV_HEADER.find((candidate) => candidate.toLowerCase() === name);
    if (!column || columns.has(column)) throw new DomainError("CsvInvalid");
    columns.set(column, index);
  }
  if (columns.size !== CSV_HEADER.length) throw new DomainError("CsvInvalid");
  return columns;
}

const FIELD_COLUMNS: Record<string, Column> = {
  topic: "Tema",
  stem: "Pregunta",
  correct: "Correcta",
  explanation: "Comentario",
  reference: "Referencia",
  sourceUrl: "Enlace",
  imageFileId: "Imagen",
  imageUrl: "Imagen",
};

function columnOf(path: readonly PropertyKey[]): string {
  const [field, index] = path;
  if (field === "options") return typeof index === "number" ? (LETTERS[index] ?? "A") : "Opciones";
  return FIELD_COLUMNS[String(field)] ?? "Fila";
}

const IMAGE_ERROR = "Imagen debe ser un enlace https:// o una referencia exportada por AERIS.";

function imageOf(cell: string): { imageFileId: string | null; imageUrl: string | null } | null {
  const value = cell.trim();
  if (value === "") return { imageFileId: null, imageUrl: null };
  if (value.startsWith(IMAGE_REF_PREFIX)) {
    return { imageFileId: value.slice(IMAGE_REF_PREFIX.length), imageUrl: null };
  }
  return value.startsWith("https://") ? { imageFileId: null, imageUrl: value } : null;
}

function inputOf(cell: (column: Column) => string): QuestionInput | string {
  const options = LETTERS.map((letter) => cell(letter));
  while (options.length > 0 && options[options.length - 1]?.trim() === "") options.pop();
  if (options.some((option) => option.trim() === "")) {
    return "Las opciones deben ser consecutivas desde A.";
  }
  const image = imageOf(cell("Imagen"));
  if (!image) return IMAGE_ERROR;

  const parsed = questionInputSchema.safeParse({
    topic: cell("Tema"),
    stem: cell("Pregunta"),
    options,
    correct: cell("Correcta").trim().toUpperCase(),
    explanation: cell("Comentario"),
    reference: cell("Referencia"),
    sourceUrl: cell("Enlace").trim() === "" ? null : cell("Enlace"),
    ...image,
  });
  if (parsed.success) return parsed.data;
  const [issue] = parsed.error.issues;
  return `${columnOf(issue?.path ?? [])}: ${issue?.message ?? ""}`;
}

export function parseQuestionCsv(data: Buffer): {
  rows: { row: number; input: QuestionInput }[];
  errors: { row: number; message: string }[];
} {
  const records = recordsOf(data);
  const columns = columnsOf(records);
  const width = records[0]?.length ?? 0;
  const rows: { row: number; input: QuestionInput }[] = [];
  const errors: { row: number; message: string }[] = [];

  for (const [index, record] of records.entries()) {
    if (index === 0 || record.every((cell) => cell.trim() === "")) continue;
    // La cabecera es la fila 1: coincide con la de la hoja de cálculo.
    const row = index + 1;
    if (record.slice(width).some((cell) => cell.trim() !== "")) {
      errors.push({ row, message: "La fila tiene más columnas que la cabecera." });
      continue;
    }
    const input = inputOf((column) => denormalize(record[columns.get(column) ?? -1] ?? ""));
    if (typeof input === "string") errors.push({ row, message: input });
    else rows.push({ row, input });
  }
  return { rows, errors };
}

export type CsvQuestion = Pick<
  QuestionRecord,
  | "topic"
  | "stem"
  | "options"
  | "correct"
  | "explanation"
  | "reference"
  | "sourceUrl"
  | "imageFileId"
  | "imageUrl"
>;

export function formatQuestionCsv(questions: readonly CsvQuestion[]): string {
  const rows = questions.map((q) => [
    q.topic,
    q.stem,
    ...LETTERS.map((_, index) => q.options[index] ?? ""),
    q.correct,
    q.explanation,
    q.reference ?? "",
    q.sourceUrl ?? "",
    q.imageFileId ? `${IMAGE_REF_PREFIX}${q.imageFileId}` : (q.imageUrl ?? ""),
  ]);
  return stringify([[...CSV_HEADER], ...rows].map((row) => row.map(neutralize)), {
    delimiter: ";",
    bom: true,
    record_delimiter: "\r\n",
    quoted: true,
  });
}
