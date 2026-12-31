// Cubre: CA-FIL-13
import { ERRORS, MB } from "@aeris/shared";
import { afterEach, describe, expect, it, vi } from "vitest";
import { checkSelectedFile, fileUrl, uploadImage, uploadProof } from "./files";

const reference = { id: "01900000-0000-7000-8000-000000000000", mime: "image/png", bytes: 1 };

function fakeFetch() {
  const calls: { path: string; init: RequestInit }[] = [];
  vi.stubGlobal("fetch", async (path: string, init: RequestInit) => {
    calls.push({ path, init });
    return new Response(JSON.stringify(reference), { status: 201 });
  });
  return calls;
}

afterEach(() => vi.unstubAllGlobals());

describe("subida", () => {
  const file = new File(["x"], "ficticio.png", { type: "image/png" });

  it("uploadImage y uploadProof envían FormData sin content-type", async () => {
    const calls = fakeFetch();

    expect(await uploadImage(file, "case_image")).toEqual(reference);
    expect(await uploadProof(file)).toEqual(reference);

    expect(calls.map((c) => [c.path, c.init.method])).toEqual([
      ["/api/files/images", "POST"],
      ["/api/files/proofs", "POST"],
    ]);
    for (const { init } of calls) {
      expect(init.body).toBeInstanceOf(FormData);
      expect(new Headers(init.headers).has("content-type")).toBe(false);
      expect((init.body as FormData).get("file")).toBeInstanceOf(File);
    }
    expect((calls[0]?.init.body as FormData).get("purpose")).toBe("case_image");
  });
});

describe("checkSelectedFile", () => {
  it("avisa del tamaño y del tipo antes de enviar", () => {
    const tooLarge = ERRORS.TooLarge.message;
    const unsupported = ERRORS.UnsupportedType.message;

    expect(checkSelectedFile({ size: 12 * MB, type: "image/png" }, "image")).toBeNull();
    expect(checkSelectedFile({ size: 12 * MB + 1, type: "image/png" }, "image")).toBe(tooLarge);
    expect(checkSelectedFile({ size: 8 * MB + 1, type: "application/pdf" }, "proof")).toBe(
      tooLarge,
    );
    expect(checkSelectedFile({ size: 1, type: "application/pdf" }, "proof")).toBeNull();
    expect(checkSelectedFile({ size: 1, type: "application/pdf" }, "image")).toBe(unsupported);
    expect(checkSelectedFile({ size: 1, type: "application/dicom" }, "proof")).toBe(unsupported);
    expect(checkSelectedFile({ size: 1, type: "" }, "image")).toBeNull();
  });

  it("fileUrl apunta a la API", () => {
    expect(fileUrl("abc")).toBe("/api/files/abc");
  });
});
