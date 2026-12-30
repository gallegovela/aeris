// Cubre: CA-POR-02 (una prueba por fila de RF-POR-02)
import type { MeResponse } from "@aeris/shared";
import { describe, expect, it } from "vitest";
import { landingCta } from "./landing-cta";

const base: MeResponse = {
  account: { email: "ficticio@fixture.example", firstName: "Nombre", lastName: "Ficticio" },
  membership: null,
  hospital: null,
  memberships: [],
  invitations: [],
  platformRoles: [],
  platformHospitals: [],
};

const active: MeResponse = {
  ...base,
  membership: {
    id: "m",
    hospitalId: "h",
    alias: "Alias ficticio",
    isAdmin: true,
    status: "active",
    enrollments: [],
  },
  memberships: [{ hospitalId: "h", hospitalName: "Hospital", isAdmin: true, status: "active" }],
};

const toCampus = { label: "Entrar al campus", to: "/inicio" };

describe("landingCta", () => {
  it("sin sesión", () => {
    expect(landingCta(null)).toEqual({
      button: { label: "Entrar al campus", to: "/acceso" },
      status: null,
    });
  });

  it("con membresía activa o rol de plataforma", () => {
    expect(landingCta(active)).toEqual({
      button: toCampus,
      status: "Sesión iniciada · Administrador",
    });
    expect(landingCta({ ...base, platformRoles: ["platform_admin"] })).toEqual({
      button: toCampus,
      status: "Sesión iniciada · Administrador de plataforma",
    });
    // Sin hospital elegido no hay rol que mostrar.
    expect(landingCta({ ...active, membership: null })).toEqual({
      button: toCampus,
      status: "Sesión iniciada",
    });
  });

  it("sin lo anterior y con invitación", () => {
    const invitations = [
      { hospitalId: "h", hospitalName: "Hospital", isAdmin: false, alias: null, courses: [] },
    ];
    expect(landingCta({ ...base, invitations })).toEqual({
      button: { label: "Crear mi perfil", to: "/acceso/perfil" },
      status: "Sesión iniciada",
    });
  });

  it("suspendida o sin acceso", () => {
    const suspended: MeResponse = {
      ...base,
      memberships: [
        { hospitalId: "h", hospitalName: "Hospital", isAdmin: false, status: "suspended" },
      ],
    };
    const expected = { button: null, status: "Sesión iniciada · Acceso no disponible" };
    expect(landingCta(suspended)).toEqual(expected);
    expect(landingCta(base)).toEqual(expected);
  });
});
