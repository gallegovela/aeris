// Importación CSV con su informe (RF-BNK-05).
import { type CsvReport, ERRORS } from "@aeris/shared";
import { useQueryClient } from "@tanstack/react-query";
import { type FormEvent, useEffect, useRef, useState } from "react";
import { invalidateQuestions } from "../../hooks/use-questions";
import { apiFetch } from "../../lib/api";
import { Button } from "../ui/button";
import { Label } from "../ui/label";

/** El servidor vuelve a comprobarlo. */
const MAX_BYTES = 2 * 1024 * 1024;

function Rows({ title, rows }: { title: string; rows: { row: number; text: string }[] }) {
  return (
    <section className="flex flex-col gap-1">
      <h3 className="font-medium text-ink">
        {title}: {rows.length}
      </h3>
      {rows.length > 0 && (
        <ul className="list-disc pl-5 text-sm">
          {rows.map(({ row, text }) => (
            <li key={`${row}-${text}`} className="break-words">
              Fila {row}: {text}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export function ImportDialog({ moduleId, onClose }: { moduleId: string; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const queryClient = useQueryClient();
  const [file, setFile] = useState<File | null>(null);
  const [report, setReport] = useState<CsvReport | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const [sending, setSending] = useState(false);

  useEffect(() => {
    if (!ref.current?.open) ref.current?.showModal();
  }, []);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!file) return;
    setReport(null);
    setFailure(null);
    if (file.size > MAX_BYTES) return setFailure(ERRORS.CsvTooLarge.message);
    setSending(true);
    const body = new FormData();
    body.set("file", file);
    try {
      setReport(
        await apiFetch<CsvReport>(
          `/api/modules/${encodeURIComponent(moduleId)}/questions/import`,
          { method: "POST", body },
        ),
      );
      await invalidateQuestions(queryClient);
    } catch (error) {
      setFailure(error instanceof Error ? error.message : ERRORS.CsvInvalid.message);
    } finally {
      setSending(false);
    }
  };

  return (
    <dialog
      ref={ref}
      aria-label="Importar CSV"
      onClose={onClose}
      className="m-auto max-h-[90vh] w-[min(36rem,calc(100%-2rem))] overflow-x-hidden overflow-y-auto rounded-md border border-line bg-white p-4 text-text backdrop:bg-ink/50"
    >
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 className="font-serif text-2xl text-ink">Importar CSV</h2>
        <Button type="button" variant="outline" size="sm" onClick={onClose}>
          Cerrar
        </Button>
      </div>
      <form className="flex min-w-0 flex-col gap-3" onSubmit={submit}>
        <a href="/api/questions/csv-template" download className="self-start text-primary underline">
          Descargar plantilla
        </a>
        <Label htmlFor="csv-file">Fichero CSV</Label>
        <input
          id="csv-file"
          type="file"
          accept=".csv,text/csv"
          className="w-full min-w-0 text-sm"
          onChange={(event) => setFile(event.target.files?.[0] ?? null)}
        />
        <Button type="submit" className="self-start" disabled={!file || sending}>
          Importar
        </Button>
      </form>
      {failure && (
        <p role="alert" className="mt-3 text-danger">
          {failure}
        </p>
      )}
      {report && (
        <div role="status" className="mt-3 flex flex-col gap-2">
          <p className="font-medium text-ink">Importadas: {report.imported}</p>
          <Rows
            title="Repetidas"
            rows={report.duplicates.map(({ row, stem }) => ({ row, text: stem }))}
          />
          <Rows
            title="Errores"
            rows={report.errors.map(({ row, message }) => ({ row, text: message }))}
          />
          <Rows
            title="Avisos"
            rows={report.warnings.map(({ row, message }) => ({ row, text: message }))}
          />
        </div>
      )}
    </dialog>
  );
}
