// Cubre: CA-MOD-04
import { describe, expect, it } from "vitest";
import { createModuleSchema, topicsOf, updateModuleSchema } from "./modules.schema.js";

const valid = {
  name: "Módulo ficticio",
  cover: 1,
  description: "",
  syllabus: "",
  courseIds: [],
  residentIds: [],
  startDate: "2026-01-10",
  dueDate: "2026-01-10",
  mandatory: false,
  simulationsAllowed: false,
  pilotNotice: false,
  activities: [],
  bibliography: [],
};

const ok = (change: object) => updateModuleSchema.safeParse({ ...valid, ...change }).success;

describe("contratos de módulos", () => {
  it("admite el mismo día de inicio y límite, y fechas abiertas", () => {
    expect(ok({})).toBe(true);
    expect(ok({ startDate: null })).toBe(true);
    expect(ok({ dueDate: null })).toBe(true);
  });

  it("rechaza una fecha límite anterior al inicio", () => {
    const result = updateModuleSchema.safeParse({ ...valid, dueDate: "2026-01-09" });

    expect(result.error?.issues.map((issue) => [issue.path, issue.message])).toEqual([
      [["dueDate"], "La fecha límite no puede ser anterior al inicio."],
    ]);
  });

  it("mide el nombre en puntos de código, hasta 90", () => {
    expect(ok({ name: "🩺".repeat(90) })).toBe(true);
    expect(ok({ name: "a".repeat(91) })).toBe(false);
    expect(ok({ name: "   " })).toBe(false);
  });

  it("solo admite enlaces https://", () => {
    const link = (url: string) => ({ activities: [{ title: "Actividad", url }] });

    expect(ok(link("https://example.org/a"))).toBe(true);
    expect(ok(link("http://example.org/a"))).toBe(false);
    expect(ok(link("HTTPS://example.org/a"))).toBe(false);
    expect(ok(link("https://"))).toBe(false);
    expect(ok({ bibliography: [{ title: "Guía", source: "", url: "http://example.org" }] })).toBe(
      false,
    );
  });

  it("limita portada, descripción y temario", () => {
    expect(ok({ cover: 7 })).toBe(false);
    expect(ok({ description: "a".repeat(1501) })).toBe(false);
    expect(ok({ syllabus: "a".repeat(15001) })).toBe(false);
  });

  it("el itinerario solo se envía al crear; `published` nunca", () => {
    const itineraryId = "01900000-0000-7000-8000-000000000000";

    expect(createModuleSchema.safeParse({ ...valid, itineraryId }).success).toBe(true);
    expect(ok({ itineraryId })).toBe(false);
    expect(ok({ published: true })).toBe(false);
  });

  it("topicsOf recorta, omite vacías y no repite", () => {
    expect(topicsOf(" Apendicitis \r\n\nColecistitis\nApendicitis\n")).toEqual([
      "Apendicitis",
      "Colecistitis",
    ]);
  });
});
