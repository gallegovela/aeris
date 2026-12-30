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

describe("hospitalChoices", () => {
  it("con dos hospitales ofrece un desplegable", () => {
    const memberships = [membership("a"), membership("b")];
    expect(hospitalChoices({ memberships, hospital: hospital("b") })).toEqual({
      kind: "select",
      value: "b",
      options,
    });
    expect(hospitalChoices({ memberships, hospital: null })).toEqual({
      kind: "select",
      value: "",
      options,
    });
  });

  it("con uno solo muestra el nombre", () => {
    expect(
      hospitalChoices({
        memberships: [membership("a"), membership("b", "suspended")],
        hospital: hospital("a"),
      }),
    ).toEqual({ kind: "label", name: "Hospital a" });
  });

  it("con uno activo que no es el de la sesión permite elegirlo", () => {
    expect(
      hospitalChoices({
        memberships: [membership("a", "suspended"), membership("b")],
        hospital: hospital("a"),
      }),
    ).toEqual({ kind: "select", value: "", options: [{ id: "b", name: "Hospital b" }] });
  });

  // Consulta de plataforma (#27): el hospital de la sesión no está entre las membresías.
  it("con un hospital ajeno en la sesión no marca ninguno como elegido", () => {
    expect(hospitalChoices({ memberships: [], hospital: hospital("z") })).toEqual({
      kind: "label",
      name: "Hospital z",
    });
    expect(
      hospitalChoices({ memberships: [membership("a")], hospital: hospital("z") }),
    ).toEqual({ kind: "select", value: "", options: [{ id: "a", name: "Hospital a" }] });
    expect(
      hospitalChoices({
        memberships: [membership("a"), membership("b")],
        hospital: hospital("z"),
      }),
    ).toEqual({ kind: "select", value: "", options });
  });

  it("sin activos muestra el de la sesión o nada", () => {
    expect(
      hospitalChoices({
        memberships: [membership("a", "suspended")],
        hospital: hospital("a"),
      }),
    ).toEqual({ kind: "label", name: "Hospital a" });
    expect(hospitalChoices({ memberships: [], hospital: null })).toEqual({ kind: "none" });
  });
});
