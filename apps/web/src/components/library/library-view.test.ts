// Cubre: CA-BIB-02
import type { LibraryModule } from "@aeris/shared";
import { describe, expect, it } from "vitest";
import { filterLibrary } from "./library-view";

const resource = (title: string, source = "") => ({
  title,
  source,
  url: "https://example.org/x",
});

const module = (id: string, ...resources: LibraryModule["resources"]): LibraryModule => ({
  id,
  name: `Módulo ${id}`,
  published: true,
  canEdit: true,
  resources,
});

const MODULES = [
  module("a", resource("Guía WSES 2020"), resource("Criterios de Bolonia 2017")),
  module("b", resource("Revisión de cirugía", "Cirugía Española 2021")),
  module("c"),
];

const shown = (moduleId: string, query: string) =>
  filterLibrary(MODULES, { moduleId, query }).map((m) => [m.id, m.resources.map((r) => r.title)]);

describe("filterLibrary", () => {
  it("«Bolonia» deja solo esa referencia", () => {
    expect(shown("", " Bolonia ")).toEqual([["a", ["Criterios de Bolonia 2017"]]]);
  });

  it("sin acentos ni mayúsculas", () => {
    expect(shown("", "REVISION DE CIRUGIA")).toEqual([["b", ["Revisión de cirugía"]]]);
    expect(shown("", "guia")).toEqual([["a", ["Guía WSES 2020"]]]);
  });

  it("por fuente", () => {
    expect(shown("", "española 2021")).toEqual([["b", ["Revisión de cirugía"]]]);
  });

  it("por módulo", () => {
    expect(shown("b", "")).toEqual([["b", ["Revisión de cirugía"]]]);
    expect(shown("b", "Bolonia")).toEqual([]);
    expect(shown("", "").map(([id]) => id)).toEqual(["a", "b"]);
  });

  it("módulo sin recursos: solo al elegirlo y sin buscar", () => {
    expect(shown("c", "  ")).toEqual([["c", []]]);
    expect(shown("c", "guía")).toEqual([]);
  });
});
