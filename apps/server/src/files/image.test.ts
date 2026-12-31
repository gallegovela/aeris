// Cubre: CA-FIL-02
import { randomBytes } from "node:crypto";
import { IMAGE_OUTPUT_MAX_BYTES, MB } from "@aeris/shared";
import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { processImage } from "./image.js";

const solid = (width: number, height: number) =>
  sharp({ create: { width, height, channels: 3, background: "#122f45" } });

/** Ruido: apenas se comprime. */
const noise = (side: number) =>
  sharp(randomBytes(side * side * 3), { raw: { width: side, height: side, channels: 3 } });

describe("processImage", () => {
  it("un JPEG con EXIF y 4000 px sale sin EXIF y acotado", async () => {
    const input = await solid(4000, 2000)
      .withExif({ IFD0: { Copyright: "Dato ficticio" } })
      .jpeg()
      .toBuffer();
    expect((await sharp(input).metadata()).exif).toBeDefined();

    const output = await processImage(input);
    const meta = await sharp(output.data).metadata();

    expect(output).toMatchObject({ mime: "image/jpeg", width: 2560, height: 1280 });
    expect(meta.exif).toBeUndefined();
    expect(output.data.length).toBeLessThanOrEqual(IMAGE_OUTPUT_MAX_BYTES);
  });

  it("aplica la orientación y no amplía", async () => {
    const input = await solid(40, 20).withMetadata({ orientation: 6 }).jpeg().toBuffer();

    expect(await processImage(input)).toMatchObject({ width: 20, height: 40 });
  });

  it("una salida de más de 8 MB pasa a WebP y cabe", async () => {
    const input = await noise(2400).png().toBuffer();
    expect(input.length).toBeGreaterThan(8 * MB);

    const output = await processImage(input);

    expect(output.mime).toBe("image/webp");
    expect(output.data.length).toBeLessThanOrEqual(IMAGE_OUTPUT_MAX_BYTES);
  });

  it("conserva el formato de entrada", async () => {
    for (const format of ["png", "webp"] as const) {
      const input = await solid(10, 10).toFormat(format).toBuffer();
      expect((await processImage(input)).mime).toBe(`image/${format}`);
    }
  });

  it("demasiados píxeles → TooLarge", async () => {
    const input = await sharp({
      create: { width: 10_001, height: 10_000, channels: 3, background: "#000000" },
      limitInputPixels: false,
    })
      .png()
      .toBuffer();

    await expect(processImage(input)).rejects.toMatchObject({ code: "TooLarge" });
  });

  it("un fichero truncado o que no es imagen → UnsupportedType", async () => {
    const png = await noise(64).png().toBuffer();

    for (const input of [png.subarray(0, png.length / 2), Buffer.from("no es una imagen")]) {
      await expect(processImage(input)).rejects.toMatchObject({ code: "UnsupportedType" });
    }
  });
});
