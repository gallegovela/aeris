import { describe, expect, it } from "vitest";
import { formatPoints, rankRows, studyPoints, totalPoints } from "./ranking.js";

const weights = {
  publication: 15,
  research: 10,
  congress: 8,
  course: 5,
  clinical_session: 3,
  other: 2,
};

// Cubre: CA-REG-08
describe("puntuación", () => {
  it("225/300 + 2 sesiones + 1 curso + 1 comunicación = 34", () => {
    const study = studyPoints(225, 300, 20);
    const counts = { clinical_session: 2, course: 1, congress: 1 };

    expect(study).toBe(15);
    expect(totalPoints({ study, counts, weights })).toBe(34);
  });

  it("sin banco de preguntas el estudio no puntúa", () => {
    expect(studyPoints(0, 0, 20)).toBe(0);
  });

  it("los empates comparten posición y la siguiente salta", () => {
    const rows = [
      { alias: "Zoe", total: 10 },
      { alias: "Ana", total: 10 },
      { alias: "Eva", total: 5 },
    ];

    expect(rankRows(rows)).toEqual([
      { alias: "Ana", total: 10, position: 1 },
      { alias: "Zoe", total: 10, position: 1 },
      { alias: "Eva", total: 5, position: 3 },
    ]);
    expect(rows[0]).toEqual({ alias: "Zoe", total: 10 });
  });

  it("el error binario no rompe un empate", () => {
    const ranked = rankRows([
      { alias: "B", total: 0.1 + 0.2 },
      { alias: "A", total: 0.3 },
    ]);

    expect(ranked.map((row) => [row.alias, row.position])).toEqual([
      ["A", 1],
      ["B", 1],
    ]);
  });
});

// Cubre: CA-REG-14
describe("formato", () => {
  it("no redondea al calcular y muestra 2 decimales", () => {
    const value = studyPoints(225, 299, 20);

    expect(value).toBe(4500 / 299);
    expect(formatPoints(value)).toBe("15,05");
    expect(formatPoints(15.0418)).toBe("15,04");
    expect(formatPoints(34)).toBe("34,00");
  });
});
