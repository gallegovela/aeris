// Cubre: CA-MOD-13
import { describe, expect, it } from "vitest";
import { filterModules, tabCounts } from "./catalog";

const modules = [
  { name: "Urgencias básico", published: true },
  { name: "Cirugía colorrectal", published: false },
  { name: "Hepatobiliopancreática", published: false },
];

const names = (query: string, tab: "all" | "published" | "draft" = "all") =>
  filterModules(modules, { tab, query }).map((m) => m.name);

describe("catálogo", () => {
  it("busca por nombre sin distinguir mayúsculas ni acentos", () => {
    expect(names("BASICO")).toEqual(["Urgencias básico"]);
    expect(names("cirugia")).toEqual(["Cirugía colorrectal"]);
    expect(names("  pancreatica ")).toEqual(["Hepatobiliopancreática"]);
    expect(names("trauma")).toEqual([]);
  });

  it("filtra por pestaña y búsqueda a la vez", () => {
    expect(names("", "published")).toEqual(["Urgencias básico"]);
    expect(names("", "draft")).toHaveLength(2);
    expect(names("urgencias", "draft")).toEqual([]);
  });

  it("contadores de las pestañas", () => {
    expect(tabCounts(modules)).toEqual({ all: 3, published: 1, draft: 2 });
  });
});
