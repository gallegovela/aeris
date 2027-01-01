// Cubre: RF-LOG-02, RF-LOG-03
import type { AchievementStaffRow } from "@aeris/shared";
import { describe, expect, it } from "vitest";
import { filterReview, formatDay } from "./view";

const row = (id: string, over: Partial<AchievementStaffRow>): AchievementStaffRow => ({
  id,
  category: "other",
  title: "Logro ficticio",
  doneOn: "2026-03-10",
  year: 2026,
  description: null,
  status: "pending",
  reviewComment: null,
  proofFileId: "f",
  revision: 1,
  alias: "Alias",
  courseNames: ["R1"],
  canReview: true,
  ...over,
});

const rows = [
  row("a", { alias: "Águila", title: "Sesión de vesícula" }),
  row("b", { category: "publication", status: "validated" }),
  row("c", { description: "Revista inventada", status: "returned" }),
];

const ids = (...args: Parameters<typeof filterReview>) => filterReview(...args).map((r) => r.id);

describe("filterReview", () => {
  it("filtra por pestaña", () => {
    expect(ids(rows, "all", "")).toEqual(["a", "b", "c"]);
    expect(ids(rows, "pending", "")).toEqual(["a"]);
    expect(ids(rows, "validated", "")).toEqual(["b"]);
    expect(ids(rows, "returned", "")).toEqual(["c"]);
  });

  it("busca en alias, título, descripción y categoría, sin mayúsculas ni tildes", () => {
    expect(ids(rows, "all", "  aguila ")).toEqual(["a"]);
    expect(ids(rows, "all", "VESICULA")).toEqual(["a"]);
    expect(ids(rows, "all", "revista")).toEqual(["c"]);
    expect(ids(rows, "all", "publicacion")).toEqual(["b"]);
    expect(ids(rows, "pending", "revista")).toEqual([]);
  });
});

describe("formatDay", () => {
  it("escribe el día como dd/mm/aaaa", () => {
    expect(formatDay("2026-03-05")).toBe("05/03/2026");
  });
});
