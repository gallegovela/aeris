// Subida y dirección de los ficheros. El servidor vuelve a comprobarlo todo.
import {
  ERRORS,
  type FileRef,
  IMAGE_INPUT_MAX_BYTES,
  IMAGE_MIMES,
  type ImagePurpose,
  PROOF_MAX_BYTES,
  PROOF_MIMES,
} from "@aeris/shared";
import { apiFetch } from "./api";

export const fileUrl = (id: string): string => `/api/files/${id}`;

/** Mensaje de error antes de enviar, o `null`. Un `type` vacío se admite. */
export function checkSelectedFile(
  file: { size: number; type: string },
  kind: "image" | "proof",
): string | null {
  const image = kind === "image";
  const mimes: readonly string[] = image ? IMAGE_MIMES : PROOF_MIMES;
  if (file.type !== "" && !mimes.includes(file.type)) return ERRORS.UnsupportedType.message;
  const max = image ? IMAGE_INPUT_MAX_BYTES : PROOF_MAX_BYTES;
  return file.size > max ? ERRORS.TooLarge.message : null;
}

const upload = (path: string, fields: Record<string, string | File>) => {
  const body = new FormData();
  for (const [name, value] of Object.entries(fields)) body.set(name, value);
  return apiFetch<FileRef>(path, { method: "POST", body });
};

export const uploadImage = (file: File, purpose: ImagePurpose): Promise<FileRef> =>
  upload("/api/files/images", { file, purpose });

export const uploadProof = (file: File): Promise<FileRef> => upload("/api/files/proofs", { file });
