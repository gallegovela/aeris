// Cubre: CA-NAV-14
import type { MeResponse } from "@aeris/shared";
import { describe, expect, it } from "vitest";
import { hospitalChoices } from "./hospital-choices";

const membership = (
  id: string,
  status: "active" | "suspended" = "active",
): MeResponse["memberships"][number] => ({
  hospitalId: id,
  hospitalName: `Hospital ${id}`,
  isAdmin: false,
  status,
});
const hospital = (id: string) => ({ id, name: `Hospital ${id}`, slug: id });
const options = [
  { id: "a", name: "Hospital a" },
  { id: "b", name: "Hospital b" },
];

const choices = (
  me: Pick<MeResponse, "memberships" | "hospital"> & {
    platformHospitals?: MeResponse["platformHospitals"];
  },
) => hospitalChoices({ platformHospitals: [], ...me });

describe("hospitalChoices", () => {
  it("con dos hospitales ofrece un desplegable", () => {
    const memberships = [membership("a"), membership("b")];
    expect(choices({ memberships, hospital: hospital("b") })).toEqual({
      kind: "select",
      value: "b",
      options,
    });
    expect(choices({ memberships, hospital: null })).toEqual({
      kind: "select",
      value: "",
      options,
    });
  });

  it("con uno solo muestra el nombre", () => {
    expect(
      choices({
        memberships: [membership("a"), membership("b", "suspended")],
        hospital: hospital("a"),
      }),
    ).toEqual({ kind: "label", name: "Hospital a" });
  });

  it("con uno activo que no es el de la sesión permite elegirlo", () => {
    expect(
      choices({
        memberships: [membership("a", "suspended"), membership("b")],
        hospital: hospital("a"),
      }),
    ).toEqual({ kind: "select", value: "", options: [{ id: "b", name: "Hospital b" }] });
  });

  // El hospital de la sesión no está entre las opciones.
  it("con un hospital ajeno en la sesión no marca ninguno como elegido", () => {
    expect(choices({ memberships: [], hospital: hospital("z") })).toEqual({
      kind: "label",
      name: "Hospital z",
    });
    expect(choices({ memberships: [membership("a")], hospital: hospital("z") })).toEqual({
      kind: "select",
      value: "",
      options: [{ id: "a", name: "Hospital a" }],
    });
    expect(
      choices({ memberships: [membership("a"), membership("b")], hospital: hospital("z") }),
    ).toEqual({ kind: "select", value: "", options });
  });

  it("sin activos muestra el de la sesión o nada", () => {
    expect(
      choices({ memberships: [membership("a", "suspended")], hospital: hospital("a") }),
    ).toEqual({ kind: "label", name: "Hospital a" });
    expect(choices({ memberships: [], hospital: null })).toEqual({ kind: "none" });
  });

  // Cubre: CA-DSH-08
  it("consulta de plataforma: suma los consultables detrás de los propios, sin repetir", () => {
    const platformHospitals = [hospital("a"), hospital("b")];
    expect(
      choices({ memberships: [membership("b")], hospital: hospital("a"), platformHospitals }),
    ).toEqual({
      kind: "select",
      value: "a",
      options: [
        { id: "b", name: "Hospital b" },
        { id: "a", name: "Hospital a" },
      ],
    });
    expect(choices({ memberships: [], hospital: null, platformHospitals })).toEqual({
      kind: "select",
      value: "",
      options,
    });
    expect(
      choices({ memberships: [], hospital: hospital("a"), platformHospitals: [hospital("a")] }),
    ).toEqual({ kind: "label", name: "Hospital a" });
  });
});
