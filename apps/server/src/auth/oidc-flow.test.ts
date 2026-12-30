import { randomBytes } from "node:crypto";
import { describe, expect, it } from "vitest";
import { type OidcFlow, openFlow, sealFlow } from "./oidc-flow.js";

const key = randomBytes(32);
const now = new Date("2026-06-15T10:00:00Z");
const flow: OidcFlow = {
  provider: "google",
  state: "state-ficticio",
  nonce: "nonce-ficticio",
  codeVerifier: "verificador-ficticio",
  expiresAt: now.getTime() + 600_000,
};

// Cubre: CA-AUT-32
describe("cookie del intento", () => {
  it("abre lo que ha firmado", () => {
    expect(openFlow(sealFlow(flow, key), key, now)).toEqual(flow);
  });

  it("rechaza la ausente, la alterada y la firmada con otra clave", () => {
    const sealed = sealFlow(flow, key);
    const [, signature = ""] = sealed.split(".");
    const forged = Buffer.from(JSON.stringify({ ...flow, state: "otro" })).toString("base64url");
    for (const value of [
      undefined,
      "",
      "sin-firma",
      `${sealed}.sobra`,
      `${forged}.${signature}`,
      `${sealed.slice(0, -1)}`,
      sealFlow(flow, randomBytes(32)),
    ]) {
      expect(openFlow(value, key, now)).toBeNull();
    }
  });

  it("rechaza la caducada", () => {
    expect(openFlow(sealFlow(flow, key), key, new Date(flow.expiresAt))).toBeNull();
  });
});
