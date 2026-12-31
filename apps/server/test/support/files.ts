// Ficheros ficticios para las pruebas; ninguno contiene datos reales.
import sharp from "sharp";

export const PROOF_TEXT = "JUSTIFICANTE FICTICIO";

export const pngImage = (side = 8): Promise<Buffer> =>
  sharp({ create: { width: side, height: side, channels: 3, background: "#086f69" } })
    .png()
    .toBuffer();

/** PDF mínimo, rellenado hasta `bytes`. */
export function pdfFile(bytes = 0): Buffer {
  const head = Buffer.from(`%PDF-1.7\n% ${PROOF_TEXT}\n`);
  const tail = Buffer.from("\n%%EOF\n");
  const fill = Math.max(0, bytes - head.length - tail.length);
  return Buffer.concat([head, Buffer.alloc(fill, " "), tail]);
}

/** Preámbulo de 128 bytes y la marca `DICM`. */
export const dicomFile = (): Buffer =>
  Buffer.concat([Buffer.alloc(128), Buffer.from("DICM"), Buffer.alloc(64)]);

/** Cabecera de un ejecutable de Linux. */
export const executableFile = (): Buffer =>
  Buffer.concat([Buffer.from([0x7f, 0x45, 0x4c, 0x46, 2, 1, 1]), Buffer.alloc(128)]);

export function uploadForm(
  data: Buffer,
  fields: Record<string, string> = {},
  name = "fichero.png",
): FormData {
  const form = new FormData();
  form.set("file", new File([new Uint8Array(data)], name, { type: "image/png" }));
  for (const [key, value] of Object.entries(fields)) form.set(key, value);
  return form;
}
