// Cubre: CA-FIL-03
import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { detectType } from "./sniff.js";

const image = (format: "jpeg" | "png" | "webp") =>
  sharp({ create: { width: 4, height: 4, channels: 3, background: "#000000" } })
    .toFormat(format)
    .toBuffer();

describe("detectType", () => {
  it.each(["jpeg", "png", "webp"] as const)("reconoce %s por la firma", async (format) => {
    expect(await detectType(await image(format))).toBe(format);
  });

  it("reconoce un PDF", async () => {
    expect(await detectType(Buffer.from("%PDF-1.7\n%%EOF\n"))).toBe("pdf");
  });

  it("DICM en el byte 128 es DICOM aunque la cabecera sea de otro formato", async () => {
    const plain = Buffer.concat([Buffer.alloc(128), Buffer.from("DICM")]);
    const disguised = Buffer.concat([await image("png"), Buffer.alloc(200)]);
    disguised.write("DICM", 128, "latin1");

    expect(await detectType(plain)).toBe("dicom");
    expect(await detectType(disguised)).toBe("dicom");
  });

  it("lo demás es desconocido", async () => {
    const gif = Buffer.from("GIF89a\x01\x00\x01\x00\x00\x00\x00;", "latin1");
    for (const input of [gif, Buffer.from("texto plano"), Buffer.alloc(0)]) {
      expect(await detectType(input)).toBe("unknown");
    }
  });
});
