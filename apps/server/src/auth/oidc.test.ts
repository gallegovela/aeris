import { describe, expect, it } from "vitest";
import { createOidcProvider } from "./oidc.js";
import { type EnabledProvider, PROVIDERS } from "./providers.js";

const credentials = { clientId: "cliente-ficticio", clientSecret: "secreto-ficticio" };

const provider: EnabledProvider = {
  id: "pruebas",
  label: "Pruebas",
  issuer: "https://proveedor.example",
  scope: "openid email",
  pkce: true,
  nonce: true,
  ...credentials,
};

// Cubre: CA-AUT-32
describe("emisor con https", () => {
  it.each([
    { issuer: "http://proveedor.example" },
    { discoveryUrl: "http://proveedor.example/.well-known/openid-configuration" },
  ])("rechaza %o sin la opción de pruebas", (change) => {
    expect(() => createOidcProvider({ ...provider, ...change })).toThrow("https");
    expect(() =>
      createOidcProvider({ ...provider, ...change }, { allowInsecureIssuer: true }),
    ).not.toThrow();
  });

  it("los del catálogo son https", () => {
    for (const definition of PROVIDERS) {
      expect(() => createOidcProvider({ ...definition, ...credentials })).not.toThrow();
    }
  });
});
