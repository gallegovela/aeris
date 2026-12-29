import { describe, expect, it } from "vitest";
import { loadConfig } from "./config.js";

const env: NodeJS.ProcessEnv = {
  DATABASE_URL: "postgres://usuario:clave@bd:5432/aeris",
  S3_ENDPOINT: "http://garage:3900",
  S3_REGION: "garage",
  S3_BUCKET: "bucket",
  S3_ACCESS_KEY_ID: "clave",
  S3_SECRET_ACCESS_KEY: "secreto",
  SMTP_URL: "smtp://correo:1025",
  MAIL_FROM: "AERIS <no-responder@aeris.example>",
  APP_URL: "https://aeris.example",
};

// Cubre: CA-AUT-21
describe("APP_URL", () => {
  it.each([undefined, "", "no es una url", "localhost:3000", "ftp://aeris.example"])(
    "APP_URL no válida (%s) impide arrancar nombrando la variable",
    (APP_URL) => {
      expect(() => loadConfig({ ...env, APP_URL })).toThrow("Configuración no válida: APP_URL");
    },
  );

  it.each(["http://aeris-web:3000", "https://aeris.example"])("APP_URL admite %s", (APP_URL) => {
    expect(loadConfig({ ...env, APP_URL }).appUrl).toBe(APP_URL);
  });

  it("el correo también es obligatorio junto a APP_URL", () => {
    for (const key of ["SMTP_URL", "MAIL_FROM"]) {
      expect(() => loadConfig({ ...env, [key]: undefined })).toThrow(key);
    }
  });
});
