// Cubre: CA-MOD-03, CA-MOD-09
import type { UpdateModule } from "@aeris/shared";
import { describe, expect, it } from "vitest";
import { saveModule, type SaveModuleApi } from "./save-module";

const input: UpdateModule = {
  name: "Módulo ficticio",
  cover: 1,
  description: "",
  syllabus: "",
  courseIds: [],
  residentIds: [],
  startDate: null,
  dueDate: null,
  mandatory: false,
  simulationsAllowed: false,
  pilotNotice: false,
  activities: [],
  bibliography: [],
};

/** Anota las llamadas y falla en las rutas indicadas. */
function fakeApi(failing: string[] = []) {
  const calls: string[] = [];
  const run = async (call: string) => {
    calls.push(call);
    if (failing.includes(call)) throw new Error("Fallo ficticio");
  };
  const api: SaveModuleApi = {
    post: async <T>(path: string) => {
      await run(`POST ${path}`);
      return { id: "nuevo" } as T;
    },
    put: (path) => run(`PUT ${path}`),
  };
  return { api, calls };
}

describe("saveModule", () => {
  it("crea y publica", async () => {
    const { api, calls } = fakeApi();

    const result = await saveModule(
      { id: null, wasPublished: false, publish: true, input },
      api,
    );

    expect(result).toEqual({ ok: true, id: "nuevo" });
    expect(calls).toEqual(["POST /api/modules", "POST /api/modules/nuevo/publish"]);
  });

  it("despublica antes de guardar", async () => {
    const { api, calls } = fakeApi();

    await saveModule({ id: "m1", wasPublished: true, publish: false, input }, api);

    expect(calls).toEqual(["POST /api/modules/m1/unpublish", "PUT /api/modules/m1"]);
  });

  it("si falla despublicar, no guarda", async () => {
    const { api, calls } = fakeApi(["POST /api/modules/m1/unpublish"]);

    const result = await saveModule(
      { id: "m1", wasPublished: true, publish: false, input },
      api,
    );

    expect(result).toMatchObject({ ok: false, wasPublished: true, notice: null });
    expect(calls).toHaveLength(1);
  });

  it("despublicado sin guardar", async () => {
    const { api } = fakeApi(["PUT /api/modules/m1"]);

    const result = await saveModule(
      { id: "m1", wasPublished: true, publish: false, input },
      api,
    );

    expect(result).toEqual({
      ok: false,
      id: "m1",
      wasPublished: false,
      notice: "El módulo se ha despublicado, pero no se han guardado los cambios.",
      message: "Fallo ficticio",
    });
  });

  it("guardado sin publicar", async () => {
    const { api } = fakeApi(["POST /api/modules/nuevo/publish"]);

    const result = await saveModule(
      { id: null, wasPublished: false, publish: true, input },
      api,
    );

    expect(result).toEqual({
      ok: false,
      id: "nuevo",
      wasPublished: false,
      notice: "Los cambios se han guardado, pero no se ha publicado.",
      message: "Fallo ficticio",
    });
  });

  it("si falla guardar sin más, no avisa", async () => {
    const { api } = fakeApi(["POST /api/modules"]);

    const result = await saveModule(
      { id: null, wasPublished: false, publish: false, input },
      api,
    );

    expect(result).toMatchObject({ ok: false, id: null, wasPublished: false, notice: null });
  });
});
