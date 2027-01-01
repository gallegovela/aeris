// Cubre: CA-NAV-09, CA-NAV-10, CA-NAV-11
import type { MeResponse } from "@aeris/shared";
import { describe, expect, it } from "vitest";
import { navFor, sectionTitle } from "./nav-items";

type Me = Pick<MeResponse, "membership" | "platformRoles" | "hospital">;

const chosen = { id: "h", name: "Hospital ficticio", slug: "h" };

function me(options: {
  admin?: boolean;
  roles?: ("resident" | "tutor")[];
  platform?: boolean;
}): Me {
  return {
    hospital: chosen,
    platformRoles: options.platform ? ["platform_admin"] : [],
    membership: {
      id: "m",
      hospitalId: "h",
      alias: "Alias ficticio",
      isAdmin: options.admin ?? false,
      status: "active",
      enrollments: (options.roles ?? []).map((role) => ({
        itineraryId: "i",
        itineraryName: "Itinerario ficticio",
        courseId: role,
        courseName: "R1",
        role,
        joinDate: null,
      })),
    },
  };
}

const labels = (value: Me) =>
  navFor(value).map((section) => [section.title, section.items.map((item) => item.label)]);

const TUTORING = ["Cursos", "Seguimiento", "Logros", "Ranking anual"];

describe("navFor", () => {
  it("residente", () => {
    expect(labels(me({ roles: ["resident"] }))).toEqual([
      [null, ["Inicio"]],
      ["Campus", ["Módulos", "Simulacros", "Biblioteca"]],
      ["Formación", ["Mi progreso", "Logros", "Ranking anual"]],
    ]);
  });

  it("tutor", () => {
    expect(labels(me({ roles: ["tutor"] }))).toEqual([
      [null, ["Inicio"]],
      ["Campus", ["Módulos", "Banco de preguntas", "Biblioteca"]],
      ["Tutoría", TUTORING],
    ]);
  });

  it("administrador", () => {
    expect(labels(me({ admin: true }))).toEqual([
      [null, ["Inicio"]],
      ["Campus", ["Módulos", "Banco de preguntas", "Biblioteca"]],
      ["Tutoría", TUTORING],
      ["Administración", ["Perfiles"]],
    ]);
  });

  it("suma de roles", () => {
    expect(labels(me({ admin: true, roles: ["resident", "tutor"] }))).toEqual([
      [null, ["Inicio"]],
      ["Campus", ["Módulos", "Simulacros", "Banco de preguntas", "Biblioteca"]],
      ["Formación", ["Mi progreso", "Logros", "Ranking anual"]],
      ["Tutoría", TUTORING],
      ["Administración", ["Perfiles"]],
    ]);
  });

  it("solo de plataforma", () => {
    expect(
      labels({ membership: null, platformRoles: ["platform_admin"], hospital: null }),
    ).toEqual([
      [null, ["Inicio"]],
      ["Plataforma", ["Hospitales", "Administradores de plataforma"]],
    ]);
  });

  // Cubre: CA-DSH-08
  it("consulta de plataforma: el menú del administrador, además del propio", () => {
    const platform = ["Plataforma", ["Hospitales", "Administradores de plataforma"]];
    expect(
      labels({ membership: null, platformRoles: ["platform_admin"], hospital: chosen }),
    ).toEqual([
      [null, ["Inicio"]],
      ["Campus", ["Módulos", "Banco de preguntas", "Biblioteca"]],
      ["Tutoría", TUTORING],
      ["Administración", ["Perfiles"]],
      platform,
    ]);
    expect(labels(me({ roles: ["resident"], platform: true }))).toEqual([
      [null, ["Inicio"]],
      ["Campus", ["Módulos", "Simulacros", "Banco de preguntas", "Biblioteca"]],
      ["Formación", ["Mi progreso", "Logros", "Ranking anual"]],
      ["Tutoría", TUTORING],
      ["Administración", ["Perfiles"]],
      platform,
    ]);
  });

  it("sin roles", () => {
    expect(labels({ membership: null, platformRoles: [], hospital: null })).toEqual([
      [null, ["Inicio"]],
    ]);
    expect(labels(me({}))).toEqual([[null, ["Inicio"]]]);
  });

  // Cubre: CA-BIB-12
  it("tienen destino Inicio, Módulos, Banco, Biblioteca, Cursos y los dos Logros", () => {
    const items = navFor(me({ admin: true, roles: ["resident"], platform: true })).flatMap(
      (section) => section.items,
    );
    expect(items.filter((item) => item.to).map((item) => [item.id, item.to])).toEqual([
      ["home", "/inicio"],
      ["modules", "/modulos"],
      ["question-bank", "/banco"],
      ["library", "/biblioteca"],
      ["achievements", "/logros"],
      ["courses", "/cursos"],
      ["achievement-review", "/logros/validacion"],
    ]);
  });
});

describe("sectionTitle", () => {
  it("nombra la sección de cada ruta del campus", () => {
    expect(sectionTitle("/inicio")).toBe("Inicio");
    expect(sectionTitle("/cursos")).toBe("Cursos");
    expect(sectionTitle("/cursos/x")).toBe("Cursos");
    expect(sectionTitle("/modulos")).toBe("Módulos");
    expect(sectionTitle("/modulos/x")).toBe("Módulos");
    expect(sectionTitle("/casos/x")).toBe("Módulos");
    expect(sectionTitle("/banco")).toBe("Banco de preguntas");
    expect(sectionTitle("/banco/x")).toBe("Banco de preguntas");
    expect(sectionTitle("/biblioteca")).toBe("Biblioteca");
    expect(sectionTitle("/logros")).toBe("Logros");
    expect(sectionTitle("/logros/validacion")).toBe("Logros");
    expect(sectionTitle("/mi-perfil")).toBe("Mi perfil");
    expect(sectionTitle("/otra")).toBe("");
  });
});
