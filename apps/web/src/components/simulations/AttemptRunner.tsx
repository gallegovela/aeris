// El intento abierto: una pregunta cada vez, mapa, cuenta atrás y entrega.
import { type Letter, LETTERS } from "@aeris/shared";
import { useState } from "react";
import { type ClientAttempt, type Selection, useCountdown } from "../../hooks/use-attempts";
import { fileUrl } from "../../lib/files";
import { ImageViewer } from "../files/ImageViewer";
import { Button } from "../ui/button";

const two = (value: number) => String(value).padStart(2, "0");

/** `mm:ss`; desde una hora, `h:mm:ss`. */
function clock(seconds: number): string {
  const hours = Math.floor(seconds / 3600);
  const rest = `${two(Math.floor((seconds % 3600) / 60))}:${two(seconds % 60)}`;
  return hours > 0 ? `${hours}:${rest}` : rest;
}

export function AttemptRunner({
  attempt,
  pending,
  submitting,
  onSelect,
  onSubmit,
}: {
  attempt: ClientAttempt;
  /** Lo que se está guardando, por ítem. */
  pending: ReadonlyMap<string, Letter | null>;
  submitting: boolean;
  onSelect: (selection: Selection) => void;
  onSubmit: () => void;
}) {
  const { items } = attempt;
  const [index, setIndex] = useState(() =>
    Math.max(
      0,
      items.findIndex((item) => item.selected === null),
    ),
  );
  const [confirming, setConfirming] = useState(false);
  const remaining = useCountdown(attempt.id, attempt.deadlineMs);
  const item = items[index];
  if (!item) return null;

  const saving = pending.has(item.itemId);
  const shown = saving ? (pending.get(item.itemId) ?? null) : item.selected;
  const blanks = items.filter((other) => other.selected === null).length;
  const select = (selected: Letter | null) =>
    onSelect({ itemId: item.itemId, position: item.position, selected });
  const imageSrc = item.imageFileId ? fileUrl(item.imageFileId) : item.imageUrl;

  return (
    <div className="flex min-w-0 flex-col gap-3 break-words">
      {remaining !== null && (
        <p className="font-medium text-ink">Tiempo restante: {clock(remaining)}</p>
      )}
      <h2 className="font-serif text-2xl text-ink">
        Pregunta {item.position} de {items.length}
      </h2>
      <p className="text-xs font-semibold tracking-widest text-muted uppercase">{item.topic}</p>
      <p className="font-medium whitespace-pre-line text-ink">{item.stem}</p>
      {imageSrc && (
        <div>
          <ImageViewer key={item.itemId} src={imageSrc} alt="Imagen de la pregunta" />
        </div>
      )}
      <fieldset className="flex min-w-0 flex-col gap-2">
        <legend className="sr-only">Opciones</legend>
        {item.options.map((option, position) => (
          <label
            key={`${item.itemId}:${option.letter}`}
            className="flex min-w-0 items-start gap-2 rounded-md border border-line p-3"
          >
            <input
              type="radio"
              name={item.itemId}
              value={option.letter}
              className="mt-1 size-4 shrink-0 accent-primary"
              checked={shown === option.letter}
              onChange={() => select(option.letter)}
            />
            <span className="min-w-0 whitespace-pre-line">
              {LETTERS[position]}. {option.text}
            </span>
          </label>
        ))}
      </fieldset>
      {saving && <p className="text-muted">Guardando…</p>}
      <Button
        type="button"
        variant="outline"
        size="sm"
        className="self-start"
        disabled={shown === null}
        onClick={() => select(null)}
      >
        Dejar en blanco
      </Button>
      <div className="flex flex-wrap justify-between gap-2">
        <Button
          type="button"
          variant="outline"
          disabled={index === 0}
          onClick={() => setIndex(index - 1)}
        >
          Anterior
        </Button>
        <Button
          type="button"
          variant="outline"
          disabled={index === items.length - 1}
          onClick={() => setIndex(index + 1)}
        >
          Siguiente
        </Button>
      </div>
      <nav aria-label="Mapa del simulacro">
        <ul className="flex max-h-60 flex-wrap gap-2 overflow-y-auto p-1">
          {items.map((other, position) => (
            <li key={other.itemId}>
              <button
                type="button"
                aria-label={`Pregunta ${other.position}: ${other.selected === null ? "en blanco" : "contestada"}`}
                aria-current={position === index ? "step" : undefined}
                className={`flex h-10 min-w-10 items-center justify-center gap-1 rounded-md border px-2 text-sm focus-visible:outline-2 focus-visible:outline-primary aria-[current=step]:border-2 aria-[current=step]:border-ink aria-[current=step]:font-bold ${other.selected === null ? "border-line bg-white text-ink" : "border-primary bg-success-soft text-primary"}`}
                onClick={() => setIndex(position)}
              >
                {other.position}
                {other.selected !== null && <span aria-hidden="true">●</span>}
              </button>
            </li>
          ))}
        </ul>
      </nav>
      {confirming ? (
        <div className="flex flex-col gap-2 rounded-md border border-accent p-3">
          <p className="text-ink">Has dejado {blanks} en blanco. ¿Entregar?</p>
          <div className="flex flex-wrap gap-2">
            <Button type="button" disabled={submitting || pending.size > 0} onClick={onSubmit}>
              Sí, entregar
            </Button>
            <Button type="button" variant="outline" onClick={() => setConfirming(false)}>
              Seguir
            </Button>
          </div>
        </div>
      ) : (
        <Button type="button" className="self-start" onClick={() => setConfirming(true)}>
          Entregar simulacro
        </Button>
      )}
    </div>
  );
}
