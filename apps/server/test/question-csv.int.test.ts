// Cubre: CA-BNK-03, CA-BNK-04, CA-BNK-14, CA-BNK-15
import type { CsvReport, QuestionDetail } from "@aeris/shared";
import { describe, expect, it } from "vitest";
import { type Harness, withAuth } from "./support/auth.js";
import { createdModule } from "./support/modules.js";
import {
  addImageFile,
  bankOf,
  bankSetup,
  createdQuestion,
  exportCsv,
  importCsv,
  questionOf,
} from "./support/questions.js";

const HEADER = "Tema,Pregunta,A,B,C,D,E,F,Correcta,Comentario,Referencia,Enlace,Imagen";
const line = (stem: string, image = "", topic = "Apendicitis") =>
  `${topic},${stem},Uno,Dos,,,,,A,Comentario ficticio.,,,${image}`;

async function imported(h: Harness, cookie: string, moduleId: string, content: string | Buffer) {
  const response = await importCsv(h, cookie, moduleId, content);
  expect(response.status).toBe(200);
  return response.body as unknown as CsvReport;
}

/** Lo que identifica una pregunta, sin ids ni versión. */
async function contents(h: Harness, cookie: string, moduleId: string) {
  const { questions } = await bankOf(h, cookie, moduleId);
  const found: Partial<QuestionDetail>[] = [];
  for (const { id } of questions) {
    const detail: Partial<QuestionDetail> = await questionOf(h, cookie, id);
    delete detail.id;
    delete detail.moduleId;
    delete detail.version;
    found.push(detail);
  }
  return found;
}

describe("banco de preguntas: CSV", () => {
  it("informe: 3 importadas, 1 repetida y 1 con error", async () => {
    await withAuth(async (h) => {
      const s = await bankSetup(h, { syllabus: "Apendicitis" });
      await createdQuestion(h, s.tutor, s.moduleId, { stem: "Pregunta previa" });
      const report = await imported(
        h,
        s.tutor,
        s.moduleId,
        [
          HEADER,
          line("Primera"),
          line("Segunda", "", "Otro tema"),
          line("  PREGUNTA  PRÉVIA "),
          "Apendicitis,Con error,Uno,,,,,,A,Comentario,,,",
          line("Tercera"),
        ].join("\n"),
      );

      expect(report.imported).toBe(3);
      expect(report.duplicates).toEqual([{ row: 4, stem: "PREGUNTA  PRÉVIA" }]);
      expect(report.errors).toEqual([{ row: 5, message: expect.any(String) }]);
      expect(report.warnings).toEqual([
        { row: 3, message: "Este tema no está en el temario del módulo." },
      ]);
      const { questions } = await bankOf(h, s.tutor, s.moduleId);
      expect(questions.map((q) => [q.position, q.stem])).toEqual([
        [1, "Pregunta previa"],
        [2, "Primera"],
        [3, "Segunda"],
        [4, "Tercera"],
      ]);
    });
  });

  it("repetida dentro del fichero se omite", async () => {
    await withAuth(async (h) => {
      const s = await bankSetup(h);
      const report = await imported(
        h,
        s.tutor,
        s.moduleId,
        [HEADER, line("Igual"), line("igual")].join("\n"),
      );
      expect(report.imported).toBe(1);
      expect(report.duplicates).toEqual([{ row: 3, stem: "igual" }]);
    });
  });

  it("más de un lote: 600 preguntas en orden", async () => {
    await withAuth(async (h) => {
      const s = await bankSetup(h);
      const rows = Array.from({ length: 600 }, (_, n) => line(`Pregunta ${n + 1}`));
      expect((await imported(h, s.tutor, s.moduleId, [HEADER, ...rows].join("\n"))).imported).toBe(
        600,
      );
      const { questions } = await bankOf(h, s.tutor, s.moduleId);
      expect(questions).toHaveLength(600);
      expect(questions[599]).toMatchObject({ position: 600, stem: "Pregunta 600", version: 1 });
    });
  });

  it("reimportado en otro módulo, las mismas preguntas, también con imagen subida", async () => {
    await withAuth(async (h) => {
      const s = await bankSetup(h);
      const imageFileId = await addImageFile(h, s.hospital.id, s.tutorMember.membershipId);
      await createdQuestion(h, s.tutor, s.moduleId, {
        stem: 'Con "comillas"; y\nsalto',
        options: ["Uno", "Dos", "Tres"],
        correct: "C",
        reference: "Referencia ficticia",
        sourceUrl: "https://example.org/fuente",
      });
      await createdQuestion(h, s.tutor, s.moduleId, { stem: "Imagen subida", imageFileId });
      await createdQuestion(h, s.tutor, s.moduleId, {
        stem: "Imagen por enlace",
        imageUrl: "https://example.org/a.png",
      });
      const target = await createdModule(h, s.tutor, s.itineraryId);

      const file = await exportCsv(h, s.tutor, s.moduleId);
      expect(file.headers.get("content-disposition")).toBe(
        `attachment; filename="preguntas-${s.moduleId}.csv"`,
      );
      const report = await imported(h, s.tutor, target, file.data);

      expect(report).toEqual({ imported: 3, duplicates: [], errors: [], warnings: [] });
      expect(await contents(h, s.tutor, target)).toEqual(await contents(h, s.tutor, s.moduleId));
    });
  });

  it("imagen subida de otro hospital o de otro tipo: error de esa fila", async () => {
    await withAuth(async (h) => {
      const s = await bankSetup(h);
      const other = await h.hospital("otro");
      const { membershipId } = await h.addMember(other.id, "ajeno@fixture.example", {
        tutor: ["R1"],
      });
      const foreign = await addImageFile(h, other.id, membershipId);
      const caseImage = await addImageFile(
        h,
        s.hospital.id,
        s.tutorMember.membershipId,
        "case_image",
      );

      const report = await imported(
        h,
        s.tutor,
        s.moduleId,
        [
          HEADER,
          line("Ajena", `aeris-imagen:${foreign}`),
          line("De caso", `aeris-imagen:${caseImage}`),
          line("Válida"),
        ].join("\n"),
      );

      const message =
        "La imagen interna no existe o no es una imagen de pregunta de este hospital.";
      expect(report.errors).toEqual([
        { row: 2, message },
        { row: 3, message },
      ]);
      expect(report.imported).toBe(1);
    });
  });

  it("BOM y separador `;`", async () => {
    await withAuth(async (h) => {
      const s = await bankSetup(h);
      const content = `\uFEFF${[HEADER, line("Con BOM")].join("\r\n").replaceAll(",", ";")}\r\n`;
      expect((await imported(h, s.tutor, s.moduleId, content)).imported).toBe(1);
    });
  });

  it("fórmula: se exporta neutralizada y se reimporta idéntica", async () => {
    await withAuth(async (h) => {
      const s = await bankSetup(h);
      await createdQuestion(h, s.tutor, s.moduleId, { stem: "=SUMA(1;2) ficticia" });
      const target = await createdModule(h, s.tutor, s.itineraryId);

      const file = await exportCsv(h, s.tutor, s.moduleId);
      expect(file.data.toString("utf8")).toContain(`"'=SUMA(1;2) ficticia"`);
      expect((await imported(h, s.tutor, target, file.data)).imported).toBe(1);
      expect((await bankOf(h, s.tutor, target)).questions[0]?.stem).toBe("=SUMA(1;2) ficticia");
    });
  });

  it("errores de fichero: 422 y 413 sin escribir nada", async () => {
    await withAuth(async (h) => {
      const s = await bankSetup(h);
      const cases: [string | Buffer, number, string][] = [
        [Buffer.from([0x54, 0xe9, 0x6d, 0x61]), 422, "CsvEncoding"],
        [line("Sin cabecera"), 422, "CsvInvalid"],
        [`${HEADER}\n${line("Válida")}\n"sin cerrar`, 422, "CsvInvalid"],
        [Buffer.alloc(2 * 1024 * 1024 + 1, "a"), 413, "CsvTooLarge"],
        [Buffer.alloc(3 * 1024 * 1024, "a"), 413, "CsvTooLarge"],
      ];
      for (const [content, status, error] of cases) {
        const response = await importCsv(h, s.tutor, s.moduleId, content);
        expect(response.status).toBe(status);
        expect(response.body).toMatchObject({ error });
      }
      expect((await bankOf(h, s.tutor, s.moduleId)).questions).toEqual([]);
    });
  });
});
