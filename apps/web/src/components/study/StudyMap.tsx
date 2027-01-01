// Mapa numerado del estudio (RF-PRA-04). El estado se distingue también sin color.
import { filterStudyMap, firstPending, type StudyFilter, type StudyMapItem } from "@aeris/shared";
import { useState } from "react";
import { Button } from "../ui/button";

const STATUS = {
  pending: { label: "pendiente", symbol: "", style: "border-line bg-white text-ink" },
  ok: { label: "acertada", symbol: "✓", style: "border-primary bg-success-soft text-primary" },
  ko: { label: "fallada", symbol: "✗", style: "border-danger bg-white text-danger" },
} as const;

const FILTERS: { value: StudyFilter; label: string }[] = [
  { value: "all", label: "Todas" },
  { value: "favorite", label: "Favoritas" },
  { value: "doubtful", label: "Dudosas" },
  { value: "failed", label: "Falladas" },
];

const nameOf = (item: StudyMapItem) =>
  [
    `Pregunta ${item.position}: ${STATUS[item.status].label}`,
    ...(item.favorite ? ["favorita"] : []),
    ...(item.doubtful ? ["dudosa"] : []),
  ].join(", ");

export function StudyMap({
  items,
  currentId,
  onSelect,
}: {
  items: StudyMapItem[];
  currentId: string | null;
  onSelect: (questionId: string) => void;
}) {
  const [filter, setFilter] = useState<StudyFilter>("all");
  const pending = firstPending(items);
  const shown = filterStudyMap(items, filter);

  return (
    <nav aria-label="Mapa de preguntas" className="flex min-w-0 flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={pending === null}
          onClick={() => {
            if (pending) onSelect(pending);
          }}
        >
          Volver a la primera pendiente
        </Button>
        <label className="flex items-center gap-2 text-sm text-ink">
          Filtro
          <select
            className="h-8 rounded-md border border-line bg-white px-2"
            value={filter}
            onChange={(event) => {
              const chosen = FILTERS.find((f) => f.value === event.target.value);
              setFilter(chosen?.value ?? "all");
            }}
          >
            {FILTERS.map(({ value, label }) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
      </div>
      {pending === null && <p className="text-muted">Has contestado todas las preguntas</p>}
      {shown.length === 0 ? (
        <p className="text-muted">Ninguna pregunta con ese filtro</p>
      ) : (
        <ul className="flex max-h-60 flex-wrap gap-2 overflow-y-auto p-1">
          {shown.map((item) => (
            <li key={item.questionId}>
              <button
                type="button"
                aria-label={nameOf(item)}
                aria-current={item.questionId === currentId ? "step" : undefined}
                className={`flex h-10 min-w-10 items-center justify-center gap-1 rounded-md border px-2 text-sm focus-visible:outline-2 focus-visible:outline-primary aria-[current=step]:border-2 aria-[current=step]:border-ink aria-[current=step]:font-bold ${STATUS[item.status].style}`}
                onClick={() => onSelect(item.questionId)}
              >
                {item.position}
                <span aria-hidden="true">
                  {STATUS[item.status].symbol}
                  {item.favorite && "★"}
                  {item.doubtful && "?"}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </nav>
  );
}
