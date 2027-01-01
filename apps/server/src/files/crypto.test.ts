// Cubre: RF-FIL-07
import { randomBytes } from "node:crypto";
import { describe, expect, it } from "vitest";
import { decrypt, encrypt } from "./crypto.js";

const key = randomBytes(32);
const plain = Buffer.from("justificante ficticio");

describe("cifrado de justificantes", () => {
  it("descifra lo que cifra, sin dejar el texto en claro", () => {
    const data = encrypt(plain, key, "hospital/fichero");

    expect(data.length).toBe(12 + 16 + plain.length);
    expect(data.includes(plain)).toBe(false);
    expect(decrypt(data, key, "hospital/fichero").equals(plain)).toBe(true);
  });

  it("usa un IV distinto cada vez", () => {
    expect(encrypt(plain, key, "a").equals(encrypt(plain, key, "a"))).toBe(false);
  });

  it("no descifra con otra clave, otro objeto o contenido alterado", () => {
    const data = encrypt(plain, key, "hospital/fichero");
    const altered = Buffer.from(data);
    altered[altered.length - 1] = (altered.at(-1) ?? 0) ^ 1;

    expect(() => decrypt(data, randomBytes(32), "hospital/fichero")).toThrow();
    expect(() => decrypt(data, key, "hospital/otro")).toThrow();
    expect(() => decrypt(altered, key, "hospital/fichero")).toThrow();
  });
});
