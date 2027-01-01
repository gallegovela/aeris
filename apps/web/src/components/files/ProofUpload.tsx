// Subida del justificante de un logro.
import type { FileRef } from "@aeris/shared";
import { fileUrl, uploadProof } from "../../lib/files";
import { FileUploadField } from "./FileUploadField";

type Props = {
  value: string | null;
  onChange: (ref: FileRef | null) => void;
  disabled?: boolean;
  onBusyChange?: (busy: boolean) => void;
};

export function ProofUpload({ value, onChange, disabled, onBusyChange }: Props) {
  return (
    <FileUploadField
      kind="proof"
      label="Justificante"
      value={value}
      onChange={onChange}
      disabled={disabled}
      onBusyChange={onBusyChange}
      upload={uploadProof}
    >
      {value && (
        <a
          href={fileUrl(value)}
          target="_blank"
          rel="noreferrer"
          className="text-sm font-medium text-primary underline"
        >
          Ver justificante
        </a>
      )}
    </FileUploadField>
  );
}
