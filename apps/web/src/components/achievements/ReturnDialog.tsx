// «Devolver»: el motivo es obligatorio.
import { RETURN_COMMENT_REQUIRED } from "@aeris/shared";
import { type FormEvent, useEffect, useRef, useState } from "react";
import { Button } from "../ui/button";
import { fieldClass } from "../ui/input";
import { Label } from "../ui/label";

export function ReturnDialog({
  title,
  busy,
  onConfirm,
  onClose,
}: {
  /** El del logro. */
  title: string;
  busy: boolean;
  onConfirm: (comment: string) => void;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [comment, setComment] = useState("");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!ref.current?.open) ref.current?.showModal();
  }, []);

  function submit(event: FormEvent) {
    event.preventDefault();
    if (comment.trim() === "") {
      setError(RETURN_COMMENT_REQUIRED);
      return;
    }
    onConfirm(comment);
  }

  return (
    <dialog
      ref={ref}
      aria-label="Devolver logro"
      onClose={onClose}
      className="m-auto max-h-[90vh] w-[min(32rem,calc(100%-2rem))] overflow-x-hidden overflow-y-auto rounded-md border border-line bg-white p-4 text-text backdrop:bg-ink/50"
    >
      <h2 className="font-serif text-2xl text-ink">Devolver logro</h2>
      <p className="break-words text-muted">{title}</p>
      <form noValidate className="mt-3 flex min-w-0 flex-col gap-3" onSubmit={submit}>
        <Label htmlFor="return-comment">Motivo de la devolución</Label>
        <textarea
          id="return-comment"
          className={`${fieldClass} h-28 py-2`}
          maxLength={1000}
          value={comment}
          onChange={(event) => setComment(event.target.value)}
        />
        {error && (
          <p role="alert" className="text-sm text-danger">
            {error}
          </p>
        )}
        <div className="flex flex-wrap gap-2">
          <Button type="submit" disabled={busy}>
            Devolver
          </Button>
          <Button type="button" variant="outline" onClick={onClose}>
            Cancelar
          </Button>
        </div>
      </form>
    </dialog>
  );
}
