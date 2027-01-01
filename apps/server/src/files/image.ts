// Reprocesado de imágenes: orientación aplicada, tamaño acotado y sin metadatos.
import { DomainError, IMAGE_MAX_PIXELS, IMAGE_MAX_SIDE, IMAGE_OUTPUT_MAX_BYTES } from "@aeris/shared";
import sharp from "sharp";

export type ImageMime = "image/jpeg" | "image/png" | "image/webp";

export type ProcessedImage = { data: Buffer; mime: ImageMime; width: number; height: number };

type Format = "jpeg" | "png" | "webp";

const QUALITY = 85;
const FALLBACK_QUALITIES = [75, 65, 55, 45];

async function formatOf(input: Buffer): Promise<{ format: Format; pixels: number }> {
  // Sin límite propio de `sharp`: el exceso de píxeles se informa como `TooLarge`.
  const meta = await sharp(input, { limitInputPixels: false })
    .metadata()
    .catch(() => null);
  const format = meta?.format;
  if (format !== "jpeg" && format !== "png" && format !== "webp") {
    throw new DomainError("UnsupportedType");
  }
  return { format, pixels: (meta?.width ?? 0) * (meta?.height ?? 0) };
}

/** `sharp` no copia metadatos salvo que se pida; de una animación, el primer fotograma. */
async function encode(input: Buffer, format: Format, quality: number) {
  const image = sharp(input, { limitInputPixels: IMAGE_MAX_PIXELS })
    .rotate()
    .resize({
      width: IMAGE_MAX_SIDE,
      height: IMAGE_MAX_SIDE,
      fit: "inside",
      withoutEnlargement: true,
    });
  const output =
    format === "jpeg"
      ? image.jpeg({ quality })
      : format === "webp"
        ? image.webp({ quality })
        : image.png();
  try {
    return await output.toBuffer({ resolveWithObject: true });
  } catch {
    // Fichero truncado o dañado.
    throw new DomainError("UnsupportedType");
  }
}

export async function processImage(input: Buffer): Promise<ProcessedImage> {
  const { format, pixels } = await formatOf(input);
  if (pixels > IMAGE_MAX_PIXELS) throw new DomainError("TooLarge");

  const result = (target: Format, { data, info }: Awaited<ReturnType<typeof encode>>) => ({
    data,
    mime: `image/${target}` as const,
    width: info.width,
    height: info.height,
  });

  const first = await encode(input, format, QUALITY);
  if (first.data.length <= IMAGE_OUTPUT_MAX_BYTES) return result(format, first);

  const target = format === "jpeg" ? "jpeg" : "webp";
  for (const quality of FALLBACK_QUALITIES) {
    const smaller = await encode(input, target, quality);
    if (smaller.data.length <= IMAGE_OUTPUT_MAX_BYTES) return result(target, smaller);
  }
  throw new DomainError("TooLarge");
}
