import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { REQUIRED_ENV_KEYS } from "../apps/server/src/config";

function readTemplate(name: string): Map<string, string> {
  const lines = readFileSync(new URL(`../${name}`, import.meta.url), "utf8").split(/\r?\n/);
  return new Map(
    lines
      .map((line) => /^([A-Z0-9_]+)=(.*)$/.exec(line))
      .filter((match) => match !== null)
      .map((match) => [match[1] ?? "", match[2] ?? ""]),
  );
}

// Cubre: CA-PLAT-13
describe("plantillas de .env", () => {
  const production = readTemplate(".env.example");
  const testing = readTemplate(".env.template");

  it.each([".env.example", ".env.template"])("%s tiene las claves que exige el servidor", (name) => {
    const keys = [...readTemplate(name).keys()];

    expect(keys).toEqual(expect.arrayContaining([...REQUIRED_ENV_KEYS]));
  });

  it("la plantilla de pruebas contiene todas las claves de producción", () => {
    expect([...testing.keys()]).toEqual(expect.arrayContaining([...production.keys()]));
  });

  it("la plantilla de pruebas no fija la base de datos ni el bucket", () => {
    expect(testing.get("DATABASE_URL")).toMatch(
      /^postgres:\/\/<usuario>:<contraseña>@shared-postgres:5432\/<[^>]+>$/,
    );
    expect(testing.get("S3_BUCKET")).toMatch(/^<[^>]+>$/);
    expect(testing.has("PROD_DB_PROBE_URL")).toBe(true);
    expect(testing.has("PROD_S3_BUCKET")).toBe(true);
  });
});
