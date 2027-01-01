// Subida de imagen de pregunta o caso, con vista previa ampliable.
import type { FileRef, ImagePurpose } from "@aeris/shared";
import { fileUrl, uploadImage } from "../../lib/files";
import { FileUploadField } from "./FileUploadField";
import { ImageViewer } from "./ImageViewer";

type Props = {
  purpose: ImagePurpose;
  value: string | null;
  onChange: (ref: FileRef | null) => void;
  disabled?: boolean;
};

export function ImageUpload({ purpose, value, onChange, disabled }: Props) {
  return (
    <FileUploadField
      kind="image"
      label="Imagen"
      value={value}
      onChange={onChange}
      disabled={disabled}
      upload={(file) => uploadImage(file, purpose)}
    >
      {value && <ImageViewer src={fileUrl(value)} alt="Imagen subida" />}
    </FileUploadField>
  );
}
