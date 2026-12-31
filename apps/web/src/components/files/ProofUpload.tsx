// Subida del justificante de un logro.
import type { FileRef } from "@aeris/shared";
import { fileUrl, uploadProof } from "../../lib/files";
import { FileUploadField } from "./FileUploadField";

type Props = {
  value: string | null;
  onChange: (ref: FileRef | null) => void;
  disabled?: boolean;
};

export function ProofUpload({ value, onChange, disabled }: Props) {
  return (
    <FileUploadField
      kind="proof"
      label="Justificante"
      value={value}
      onChange={onChange}
      disabled={disabled}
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
