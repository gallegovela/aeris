// Tipo real por la firma: ni la extensión ni el `Content-Type` cuentan.
import { fileTypeFromBuffer } from "file-type";

export type DetectedType = "jpeg" | "png" | "webp" | "pdf" | "dicom" | "unknown";

const KNOWN: Record<string, DetectedType> = {
  "image/jpeg": "jpeg",
  "image/png": "png",
  "image/webp": "webp",
  "application/pdf": "pdf",
};

export async function detectType(buf: Buffer): Promise<DetectedType> {
  // Primero: el preámbulo DICOM puede llevar la cabecera de otro formato.
  if (buf.subarray(128, 132).toString("latin1") === "DICM") return "dicom";
  const found = await fileTypeFromBuffer(buf);
  return KNOWN[found?.mime ?? ""] ?? "unknown";
}
