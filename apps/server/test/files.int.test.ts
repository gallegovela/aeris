// Límites y tipo real en las subidas: nada se guarda cuando se rechazan.
import { file } from "@aeris/db";
import { MB } from "@aeris/shared";
import { describe, expect, it } from "vitest";
import { dicomFile, executableFile, pdfFile, pngImage } from "./support/files.js";
import { filesApp } from "./support/files-app.js";
import { type Fixture, withFixture } from "./support/fixtures.js";

async function saved(f: Fixture) {
  return { rows: (await f.db.select().from(file)).length, objects: f.storage.keys().length };
}

/** Una imagen PNG válida seguida de relleno: el límite se mira antes que el contenido. */
const paddedPng = async (bytes: number) => {
  const png = await pngImage();
  return Buffer.concat([png, Buffer.alloc(bytes - png.length)]);
};

describe("subida de ficheros", () => {
  // Cubre: CA-FIL-01
  it("una imagen PNG de 14 MB → 413", async () => {
    await withFixture(async (f) => {
      const before = await saved(f);
      const response = await filesApp(f).uploadImage("tutor", await paddedPng(14 * MB));

      expect(response.status).toBe(413);
      expect(response.body.error).toBe("TooLarge");
      // También por encima del límite de la imagen y por debajo del del cuerpo.
      const close = await filesApp(f).uploadImage("tutor", await paddedPng(12 * MB + 1));
      expect(close.status).toBe(413);
      expect(await saved(f)).toEqual(before);
    });
  });

  // Cubre: CA-FIL-05, CA-LOG-08
  it("un justificante PDF de 9 MB → 413", async () => {
    await withFixture(async (f) => {
      const before = await saved(f);
      const response = await filesApp(f).uploadProof("owner", pdfFile(9 * MB));

      expect(response.status).toBe(413);
      expect(response.body.error).toBe("TooLarge");
      const close = await filesApp(f).uploadProof("owner", pdfFile(8 * MB + 1));
      expect(close.status).toBe(413);
      expect(await saved(f)).toEqual(before);
    });
  });

  // Cubre: CA-FIL-03
  it("DICOM y un no-PNG llamado .png → 415", async () => {
    await withFixture(async (f) => {
      const api = filesApp(f);
      const before = await saved(f);

      for (const data of [dicomFile(), pdfFile(), Buffer.from("no es una imagen")]) {
        const response = await api.uploadImage("tutor", data, "case_image", "falso.png");
        expect(response.status).toBe(415);
        expect(response.body.error).toBe("UnsupportedType");
      }
      expect((await api.uploadProof("owner", dicomFile())).status).toBe(415);
      expect(await saved(f)).toEqual(before);
    });
  });

  // Cubre: CA-FIL-03, CA-LOG-08
  it("un ejecutable como justificante → 415", async () => {
    await withFixture(async (f) => {
      const before = await saved(f);
      const response = await filesApp(f).uploadProof("owner", executableFile());

      expect(response.status).toBe(415);
      expect(await saved(f)).toEqual(before);
    });
  });

  // Cubre: RF-FIL-01, RF-FIL-02
  it("guarda imágenes y justificantes con prefijo del hospital", async () => {
    await withFixture(async (f) => {
      const api = filesApp(f);
      const image = await api.uploadImage("admin", await pngImage());
      const proof = await api.uploadProof("owner", pdfFile());

      expect(image.status).toBe(201);
      expect(image.body.mime).toBe("image/png");
      expect(proof.status).toBe(201);
      expect(proof.body).toMatchObject({ mime: "application/pdf" });
      for (const id of [image.body.id, proof.body.id]) {
        expect(f.storage.keys()).toContain(`${f.hospitalId}/${id}`);
      }
    });
  });

  it("sin fichero o con un propósito no válido → 422; sin permiso → 401 o 403", async () => {
    await withFixture(async (f) => {
      const api = filesApp(f);
      const png = await pngImage();

      expect((await api.uploadImage("tutor", png, "achievement_proof")).status).toBe(422);
      expect((await api.uploadImage("resident2", png)).status).toBe(403);
      expect((await api.uploadImage("nadie", png)).status).toBe(401);
      expect((await api.uploadProof("tutor", pdfFile())).status).toBe(403);
      expect((await api.uploadProof("admin", pdfFile())).status).toBe(403);
    });
  });
});
