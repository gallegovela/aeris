// Vista previa (Q38): como la verá el alumno. La decisión solo vive en el estado
// de React; no se guarda nada.
import type { Letter } from "@aeris/shared";
import { useEffect, useRef, useState } from "react";
import { useStaffCase } from "../../hooks/use-cases";
import { fileUrl } from "../../lib/files";
import { Button } from "../ui/button";
import { CaseView } from "./CaseView";

export function CasePreview({ id, onClose }: { id: string; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const item = useStaffCase(id);
  const [selected, setSelected] = useState<Letter | null>(null);
  const [confirmed, setConfirmed] = useState(false);
  const { data } = item;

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
      {item.error ? (
        <p role="alert" className="text-danger">
          {item.error.message}
        </p>
      ) : !data ? (
        <p className="text-muted">Cargando…</p>
      ) : (
        <>
          <p className="mb-2 font-serif text-xl break-words text-ink">{data.title}</p>
          <CaseView
            body={data.body}
            options={data.options}
            imageSrc={data.imageFileId ? fileUrl(data.imageFileId) : null}
            selected={selected}
            onSelect={setSelected}
            onConfirm={() => setConfirmed(true)}
            busy={false}
            solution={
              confirmed
                ? { referenceOption: data.referenceOption, explanation: data.explanation }
                : null
            }
          />
        </>
      )}
    </dialog>
  );
}
