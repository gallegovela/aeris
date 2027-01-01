// La corrección de un intento cerrado, con las opciones en el orden del banco.
import type { Attempt, AttemptItemView } from "@aeris/shared";
import { fileUrl } from "../../lib/files";
import { ImageViewer } from "../files/ImageViewer";

/** «6,0»: un decimal, con coma. */
export const scoreLabel = (score: number) => score.toFixed(1).replace(".", ",");

function Item({ item }: { item: AttemptItemView }) {
  const { solution, selected } = item;
  if (!solution) return null;
  const right = selected === solution.correct;
  const imageSrc = item.imageFileId ? fileUrl(item.imageFileId) : item.imageUrl;

  return (
    <li className="flex min-w-0 flex-col gap-2 rounded-md border border-line p-3">
      <h2 className="font-serif text-2xl text-ink">Pregunta {item.position}</h2>
      <p className="text-xs font-semibold tracking-widest text-muted uppercase">{item.topic}</p>
      <p className="font-medium whitespace-pre-line text-ink">{item.stem}</p>
      {imageSrc && (
        <div>
          <ImageViewer src={imageSrc} alt="Imagen de la pregunta" />
        </div>
      )}
      <ul className="flex flex-col gap-2">
        {item.options.map((option) => (
          <li
            key={option.letter}
            className={`rounded-md border p-2 ${option.letter === solution.correct ? "border-primary bg-success-soft" : "border-line"}`}
          >
            <span className="whitespace-pre-line">
              {option.letter}. {option.text}
            </span>
            {option.letter === selected && (
              <span className="ml-2 font-semibold text-ink">Tu respuesta</span>
            )}
            {option.letter === solution.correct && (
              <span className="ml-2 font-semibold text-primary">Correcta</span>
            )}
          </li>
        ))}
      </ul>
      {selected === null && <p className="font-medium text-muted">En blanco</p>}
      <p className={right ? "font-medium text-primary" : "font-medium text-danger"}>
        {right ? "Respuesta correcta" : "Respuesta incorrecta"}
      </p>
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
    </li>
  );
}

export function AttemptReview({ attempt }: { attempt: Attempt }) {
  const { result, items } = attempt;
  return (
    <div className="flex min-w-0 flex-col gap-3 break-words">
      {result && (
        <div className="flex flex-col gap-1">
          <p className="font-serif text-2xl text-ink">Nota: {scoreLabel(result.score)}</p>
          <p className="text-ink">
            {result.correct} aciertos de {items.length}
          </p>
        </div>
      )}
      <p className="text-muted">
        {attempt.status === "expired" ? "Vencido: corregido con lo guardado" : "Entregado"}
      </p>
      <ol className="flex min-w-0 flex-col gap-3">
        {items.map((item) => (
          <Item key={item.itemId} item={item} />
        ))}
      </ol>
    </div>
  );
}
