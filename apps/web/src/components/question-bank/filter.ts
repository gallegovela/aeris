// Buscador, filtro por tema y resumen del banco (RF-BNK-01). Puro.
import type { QuestionRow } from "@aeris/shared";

const fold = (text: string) =>
  text
    .normalize("NFD")
    .replace(/[\u0300\u0301\u0308]/g, "")
    .toLowerCase()
    .normalize("NFC");

/** `topic` vacío: todos los temas. La búsqueda mira número, tema y enunciado. */
export function filterQuestions(
  rows: readonly QuestionRow[],
  { query, topic }: { query: string; topic: string },
): QuestionRow[] {
  const wanted = fold(query.trim());
  return rows.filter(
    (row) =>
      (topic === "" || row.topic === topic) &&
      (wanted === "" ||
        String(row.position) === wanted ||
        fold(row.topic).includes(wanted) ||
        fold(row.stem).includes(wanted)),
  );
}

export function bankSummary(rows: readonly QuestionRow[]): string {
  const questions = rows.length;
  const topics = new Set(rows.map((row) => row.topic)).size;
  return `${questions} ${questions === 1 ? "pregunta" : "preguntas"} · ${topics} ${
    topics === 1 ? "tema" : "temas"
  }`;
}
