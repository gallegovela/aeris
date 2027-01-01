// Una pregunta como la ve quien la responde. Sin hooks ni peticiones: la reutiliza
// `practice`.
import { type Letter, LETTERS } from "@aeris/shared";
import { ImageViewer } from "../files/ImageViewer";
import { Button } from "../ui/button";

export type QuestionViewProps = {
  topic: string;
  stem: string;
  options: string[];
  imageSrc: string | null;
  selected: Letter | null;
  onSelect: (letter: Letter) => void;
  onConfirm: () => void;
  /** `null` hasta confirmar. */
  solution: {
    correct: Letter;
    explanation: string;
    reference: string;
    sourceUrl: string | null;
  } | null;
};

export function QuestionView({
  topic,
  stem,
  options,
  imageSrc,
  selected,
  onSelect,
  onConfirm,
  solution,
}: QuestionViewProps) {
  return (
    <div className="flex min-w-0 flex-col gap-3 break-words">
      <p className="text-xs font-semibold tracking-widest text-muted uppercase">{topic}</p>
      <p className="font-medium whitespace-pre-line text-ink">{stem}</p>
      {imageSrc && (
        <div>
          <ImageViewer src={imageSrc} alt="Imagen de la pregunta" />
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
                name="answer"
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
        <Button className="self-start" disabled={selected === null} onClick={onConfirm}>
          Confirmar respuesta
        </Button>
      ) : (
        <div className="flex min-w-0 flex-col gap-2 rounded-md border border-line p-3">
          <p
            role="status"
            className={
              selected === solution.correct ? "font-medium text-primary" : "font-medium text-danger"
            }
          >
            {selected === solution.correct ? "Respuesta correcta" : "Respuesta incorrecta"}
          </p>
          <p className="font-medium text-ink">Correcta: {solution.correct}</p>
          <p className="whitespace-pre-line">{solution.explanation}</p>
          {solution.reference && <p className="text-muted">{solution.reference}</p>}
          {solution.sourceUrl && (
            <a
              href={solution.sourceUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="self-start text-primary underline"
            >
              Fuente
            </a>
          )}
        </div>
      )}
    </div>
  );
}
