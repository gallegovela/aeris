// Base de las subidas: aviso, selector, estado, error y «Quitar».
import { ERRORS, type FileRef, IMAGE_MIMES, PROOF_MIMES } from "@aeris/shared";
import { type ChangeEvent, type ReactNode, useId, useState } from "react";
import { ApiError } from "../../lib/api";
import { checkSelectedFile } from "../../lib/files";
import { Button } from "../ui/button";
import { Label } from "../ui/label";
import { PrivacyNotice } from "./PrivacyNotice";

type Props = {
  kind: "image" | "proof";
  label: string;
  value: string | null;
  onChange: (ref: FileRef | null) => void;
  upload: (file: File) => Promise<FileRef>;
  disabled?: boolean;
  /** `true` al empezar la subida y `false` al terminar, también si falla. */
  onBusyChange?: (busy: boolean) => void;
  /** Vista del fichero ya subido. */
  children?: ReactNode;
};

/** Un 413 del proxy llega sin JSON. */
const messageOf = (error: unknown): string => {
  if (error instanceof ApiError) {
    return error.status === 413 ? ERRORS.TooLarge.message : error.message;
  }
  return "No se ha podido completar la operación. Inténtalo de nuevo.";
};

export function FileUploadField({
  kind,
  label,
  value,
  onChange,
  upload,
  disabled = false,
  onBusyChange,
  children,
}: Props) {
  const id = useId();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function select(event: ChangeEvent<HTMLInputElement>) {
    const input = event.currentTarget;
    const file = input.files?.[0];
    // Así se puede elegir otra vez el mismo fichero.
    input.value = "";
    if (!file) return;
    const invalid = checkSelectedFile(file, kind);
    setError(invalid);
    if (invalid) return;
    setBusy(true);
    onBusyChange?.(true);
    try {
      onChange(await upload(file));
    } catch (failure) {
      setError(messageOf(failure));
    } finally {
      setBusy(false);
      onBusyChange?.(false);
    }
  }

  return (
    <div className="flex flex-col gap-2">
      <Label htmlFor={id}>{label}</Label>
      <PrivacyNotice kind={kind} />
      <input
        id={id}
        type="file"
        className="text-sm text-text"
        accept={(kind === "image" ? IMAGE_MIMES : PROOF_MIMES).join(",")}
        disabled={disabled || busy}
        onChange={(event) => void select(event)}
      />
      {busy && (
        <p role="status" className="text-sm text-muted">
          Subiendo…
        </p>
      )}
      {error && (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}
      {value && (
        <div className="flex flex-wrap items-center gap-3">
          {children}
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={disabled || busy}
            onClick={() => onChange(null)}
          >
            Quitar
          </Button>
        </div>
      )}
    </div>
  );
}
