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

// Cubre: CA-AUT-33
describe("proveedores de acceso externos", () => {
  it("sin credenciales arranca y no activa ninguno", () => {
    expect(loadConfig(env).oidc).toEqual({ providers: [], incomplete: [] });
    const blank = { ...env, OIDC_GOOGLE_CLIENT_ID: "", OIDC_GOOGLE_CLIENT_SECRET: "  " };
    expect(loadConfig(blank).oidc).toEqual({ providers: [], incomplete: [] });
  });

  it("con las dos credenciales lo activa, en el orden del catálogo", () => {
    const { providers } = loadConfig({
      ...env,
      OIDC_LINKEDIN_CLIENT_ID: "id-linkedin",
      OIDC_LINKEDIN_CLIENT_SECRET: "secreto-linkedin",
      OIDC_GOOGLE_CLIENT_ID: "id-google",
      OIDC_GOOGLE_CLIENT_SECRET: "secreto-google",
    }).oidc;

    expect(providers.map((provider) => provider.id)).toEqual(["google", "linkedin"]);
  });

  it("con solo una credencial queda inactivo y nombra la que falta", () => {
    expect(loadConfig({ ...env, OIDC_GOOGLE_CLIENT_ID: "id-google" }).oidc).toEqual({
      providers: [],
      incomplete: [{ provider: "google", missing: "OIDC_GOOGLE_CLIENT_SECRET" }],
    });
  });
});

// Cubre: CA-FIL-11
describe("FILE_ENC_KEY", () => {
  it("base64 de 32 bytes activa el cifrado", () => {
    const config = loadConfig({ ...env, FILE_ENC_KEY: Buffer.alloc(32, 7).toString("base64") });

    expect(config.fileEncKeyStatus).toBe("ok");
    expect(config.fileEncKey).toEqual(Buffer.alloc(32, 7));
  });

  it.each([
    [undefined, "missing"],
    ["", "missing"],
    ["<clave de cifrado de ficheros>", "invalid"],
    [Buffer.alloc(16).toString("base64"), "invalid"],
    ["a".repeat(64), "invalid"],
  ])("con %s arranca sin clave (%s)", (FILE_ENC_KEY, status) => {
    const config = loadConfig({ ...env, FILE_ENC_KEY });

    expect(config.fileEncKey).toBeNull();
    expect(config.fileEncKeyStatus).toBe(status);
  });
});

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
