// Un caso como lo ve quien decide. Sin hooks ni peticiones: la usan el residente y
// la vista previa.
import { type Letter, LETTERS } from "@aeris/shared";
import { ImageViewer } from "../files/ImageViewer";
import { Button } from "../ui/button";

export type CaseViewProps = {
  body: string;
  options: string[];
  imageSrc: string | null;
  selected: Letter | null;
  onSelect: (letter: Letter) => void;
  onConfirm: () => void;
  busy: boolean;
  /** `null` hasta decidir. */
  solution: { referenceOption: Letter; explanation: string } | null;
};

export function CaseView({
  body,
  options,
  imageSrc,
  selected,
  onSelect,
  onConfirm,
  busy,
  solution,
}: CaseViewProps) {
  return (
    <div className="flex min-w-0 flex-col gap-3 break-words">
      <p className="whitespace-pre-line text-ink">{body}</p>
      {imageSrc && (
        <div>
          <ImageViewer src={imageSrc} alt="Imagen del caso" />
        </div>
      )}
      <fieldset className="flex min-w-0 flex-col gap-2" disabled={solution !== null}>
        <legend className="sr-only">Opciones</legend>
        {options.map((option, index) => {
          const letter = LETTERS[index] ?? "A";
          return (
            <label
              key={letter}
              className="flex min-w-0 items-start gap-2 rounded-md border border-line p-3"
            >
              <input
                type="radio"
                name="case-decision"
                className="mt-1 size-4 shrink-0 accent-primary"
                checked={selected === letter}
                onChange={() => onSelect(letter)}
              />
              <span className="min-w-0 whitespace-pre-line">
                {letter}. {option}
              </span>
            </label>
          );
        })}
      </fieldset>
      {solution === null ? (
        <Button className="self-start" disabled={selected === null || busy} onClick={onConfirm}>
          Confirmar decisión
        </Button>
      ) : (
        <div className="flex min-w-0 flex-col gap-2 rounded-md border border-line p-3">
          <div role="status" className="font-medium text-ink">
            <p>Tu decisión: {selected}</p>
            <p>Opción de referencia: {solution.referenceOption}</p>
          </div>
          <h3 className="font-serif text-xl text-ink">Explicación docente</h3>
          <p className="whitespace-pre-line">{solution.explanation}</p>
        </div>
      )}
    </div>
  );
}
