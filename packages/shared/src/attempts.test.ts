// Cubre: CA-PRA-25
import { describe, expect, it } from "vitest";
import { attemptConfigSchema, MAX_MINUTES } from "./attempts.schema.js";
import { filterPool, shuffled } from "./attempts.js";
import type { StudyMapItem } from "./practice.schema.js";

const item = (
  position: number,
  topic: string,
  change: Partial<StudyMapItem> = {},
): StudyMapItem & { topic: string } => ({
  questionId: `q${position}`,
  position,
  topic,
  status: "pending",
  favorite: false,
  doubtful: false,
  ...change,
});

const pool = [
  item(1, "Hígado", { status: "ok" }),
  item(2, "Hígado", { status: "ko", favorite: true }),
  item(3, "Colon", { doubtful: true }),
  item(4, "Colon"),
];

const positions = (filter: Parameters<typeof filterPool>[1]) =>
  filterPool(pool, filter).map((i) => i.position);

describe("filterPool", () => {
  it("«Todas» incluye las no estudiadas", () => {
    expect(positions({ topics: [], status: "all" })).toEqual([1, 2, 3, 4]);
  });

  it("filtra por estado del estudio", () => {
    expect(positions({ topics: [], status: "answered" })).toEqual([1, 2]);
    expect(positions({ topics: [], status: "failed" })).toEqual([2]);
    expect(positions({ topics: [], status: "favorite" })).toEqual([2]);
    expect(positions({ topics: [], status: "doubtful" })).toEqual([3]);
  });

  it("combina temas y estado", () => {
    expect(positions({ topics: ["Colon"], status: "all" })).toEqual([3, 4]);
    expect(positions({ topics: ["Colon", "Hígado"], status: "all" })).toEqual([1, 2, 3, 4]);
    expect(positions({ topics: ["Colon"], status: "failed" })).toEqual([]);
    expect(positions({ topics: ["Otro"], status: "all" })).toEqual([]);
  });
});

describe("shuffled", () => {
  it("permuta una copia con el azar dado", () => {
    const source = [1, 2, 3, 4];
    expect(shuffled(source, () => 0)).toEqual([2, 3, 4, 1]);
    expect(shuffled(source, (max) => max - 1)).toEqual([1, 2, 3, 4]);
    expect(source).toEqual([1, 2, 3, 4]);
  });
});

describe("attemptConfigSchema", () => {
  const config = { count: 1, topics: [], status: "all", shuffleOptions: false, minutes: 0 };

  it("sin tope de preguntas y con un límite técnico de minutos", () => {
    expect(attemptConfigSchema.safeParse({ ...config, count: 100_000 }).success).toBe(true);
    expect(attemptConfigSchema.safeParse({ ...config, minutes: MAX_MINUTES }).success).toBe(true);
    for (const change of [{ count: 0 }, { minutes: -1 }, { minutes: MAX_MINUTES + 1 }]) {
      expect(attemptConfigSchema.safeParse({ ...config, ...change }).success).toBe(false);
    }
  });
});
