// Cubre: CA-PRA-19
import { describe, expect, it } from "vitest";
import type { StudyMapItem } from "./practice.schema.js";
import { filterStudyMap, firstPending, resumeQuestionId } from "./study.js";

const item = (
  questionId: string,
  status: StudyMapItem["status"],
  marks: { favorite?: boolean; doubtful?: boolean } = {},
): StudyMapItem => ({
  questionId,
  position: Number(questionId.slice(1)),
  status,
  favorite: false,
  doubtful: false,
  ...marks,
});

const ITEMS = [
  item("q1", "ok", { favorite: true }),
  item("q2", "ko", { doubtful: true }),
  item("q3", "pending", { favorite: true }),
  item("q4", "pending"),
];
const ids = (items: StudyMapItem[]) => items.map((i) => i.questionId);

describe("mapa de estudio", () => {
  it("primera pendiente, o ninguna", () => {
    expect(firstPending(ITEMS)).toBe("q3");
    expect(firstPending(ITEMS.slice(0, 2))).toBeNull();
    expect(firstPending([])).toBeNull();
  });

  it("reanuda en el cursor, la primera pendiente o la primera", () => {
    expect(resumeQuestionId(ITEMS, "q2")).toBe("q2");
    expect(resumeQuestionId(ITEMS, "retirada")).toBe("q3");
    expect(resumeQuestionId(ITEMS, null)).toBe("q3");
    expect(resumeQuestionId(ITEMS.slice(0, 2), "retirada")).toBe("q1");
    expect(resumeQuestionId([], "q1")).toBeNull();
  });

  it("filtra por favoritas, dudosas y falladas", () => {
    expect(ids(filterStudyMap(ITEMS, "all"))).toEqual(["q1", "q2", "q3", "q4"]);
    expect(ids(filterStudyMap(ITEMS, "favorite"))).toEqual(["q1", "q3"]);
    expect(ids(filterStudyMap(ITEMS, "doubtful"))).toEqual(["q2"]);
    expect(ids(filterStudyMap(ITEMS, "failed"))).toEqual(["q2"]);
  });
});
