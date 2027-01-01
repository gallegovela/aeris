// Un módulo del catálogo, como tarjeta o como fila de la lista.
import type { ModuleCard } from "@aeris/shared";
import { Link } from "@tanstack/react-router";
import { cx } from "class-variance-authority";
import { Button } from "../ui/button";
import { coverSrc } from "./covers";

export const questionsLabel = (count: number) =>
  count === 1 ? "1 pregunta" : `${count} preguntas`;

export function ModuleCardView({
  module,
  view,
  staff,
  onConfigure,
}: {
  module: ModuleCard;
  view: "cards" | "list";
  /** Muestra el estado de publicación. */
  staff: boolean;
  onConfigure: (id: string) => void;
}) {
  return (
    <li
      className={cx(
        "flex min-w-0 overflow-hidden rounded-md border border-line bg-white break-words",
        view === "cards" ? "flex-col" : "flex-row items-start",
      )}
    >
      <img
        src={coverSrc(module.cover)}
        alt=""
        className={cx(
          "object-cover",
          view === "cards" ? "aspect-[2/1] w-full" : "m-4 mr-0 size-16 shrink-0 rounded-md",
        )}
      />
      <div className="flex min-w-0 flex-1 flex-col gap-1 p-4">
        {staff && (
          <p className="text-xs font-semibold tracking-widest text-muted uppercase">
            {module.published ? "Publicado" : "Borrador"}
          </p>
        )}
        <h2 className="font-serif text-xl text-ink">
          <Link to="/modulos/$moduleId" params={{ moduleId: module.id }} className="underline">
            {module.name}
          </Link>
        </h2>
        {module.courses.length > 0 && (
          <p className="text-muted">{module.courses.map((c) => c.name).join(" · ")}</p>
        )}
        <p className="text-muted">{questionsLabel(module.questionCount)}</p>
        {module.progress && (
          <p>
            {module.progress.done} de {module.progress.total} preguntas
          </p>
        )}
        {module.overdue && <p className="font-medium text-danger">Fuera de plazo</p>}
        {(module.canReadBank || module.canEdit) && (
          <div className="mt-2 flex flex-wrap gap-2">
            {module.canReadBank && (
              <Button asChild variant="outline" size="sm">
                <Link
                  to="/banco/$moduleId"
                  params={{ moduleId: module.id }}
                  aria-label={`Banco de preguntas de ${module.name}`}
                >
                  Banco de preguntas
                </Link>
              </Button>
            )}
            {module.canEdit && (
              <Button
                variant="outline"
                size="sm"
                aria-label={`Configurar módulo ${module.name}`}
                onClick={() => onConfigure(module.id)}
              >
                Configurar módulo
              </Button>
            )}
          </div>
        )}
      </div>
    </li>
  );
}
