// Vista previa (Q38): como la verá el alumno. La respuesta solo vive en el estado
// de React; no se guarda nada.
import type { Letter } from "@aeris/shared";
import { useEffect, useRef, useState } from "react";
import { useQuestion } from "../../hooks/use-questions";
import { fileUrl } from "../../lib/files";
import { QuestionView } from "../questions/QuestionView";
import { Button } from "../ui/button";

export function QuestionPreview({ id, onClose }: { id: string; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const question = useQuestion(id);
  const [selected, setSelected] = useState<Letter | null>(null);
  const [confirmed, setConfirmed] = useState(false);
  const { data } = question;

  useEffect(() => {
    if (!ref.current?.open) ref.current?.showModal();
  }, []);

  return (
    <dialog
      ref={ref}
      aria-label="Vista previa"
      // El visor de la imagen también es un `dialog`: su cierre no cierra este.
      onClose={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
      className="m-auto max-h-[90vh] w-[min(42rem,calc(100%-2rem))] overflow-x-hidden overflow-y-auto rounded-md border border-line bg-white p-4 text-text backdrop:bg-ink/50"
    >
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 className="font-serif text-2xl text-ink">Vista previa</h2>
        <Button type="button" variant="outline" size="sm" onClick={onClose}>
          Cerrar
        </Button>
      </div>
      <p className="mb-3 text-sm text-muted">Vista previa: no se guarda nada</p>
      {question.error ? (
        <p role="alert" className="text-danger">
          {question.error.message}
        </p>
      ) : !data ? (
        <p className="text-muted">Cargando…</p>
      ) : (
        <QuestionView
          topic={data.topic}
          stem={data.stem}
          options={data.options}
          imageSrc={data.imageFileId ? fileUrl(data.imageFileId) : data.imageUrl}
          selected={selected}
          onSelect={setSelected}
          onConfirm={() => setConfirmed(true)}
          solution={
            confirmed
              ? {
                  correct: data.correct,
                  explanation: data.explanation,
                  reference: data.reference,
                  sourceUrl: data.sourceUrl,
                }
              : null
          }
        />
      )}
    </dialog>
  );
}
