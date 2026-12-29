import { describe, expect, it } from "vitest";
import { uniqueEmail, withAuth } from "./support/auth.js";

describe("límite de solicitudes de enlace", () => {
  // Cubre: CA-AUT-07
  it("por correo: la sexta en una hora da 429", async () => {
    await withAuth(async (h) => {
      const email = uniqueEmail("nadie");
      for (let i = 0; i < 5; i += 1) expect(await h.requestLink(email)).toBe(202);

      const sixth = await h.call("/api/auth/magic-link", {
        method: "POST",
        body: { email: email.toUpperCase() },
      });
      expect(sixth.status).toBe(429);
      expect(sixth.body?.error).toBe("RateLimited");

      h.clock.now = new Date(h.clock.now.getTime() + 3_600_000 + 60_000);
      expect(await h.requestLink(email)).toBe(202);
    });
  });

  // Cubre: CA-AUT-18
  it("por IP: la vigésima primera en una hora da 429", async () => {
    await withAuth(async (h) => {
      const from = (ip: string) => ({ "x-real-ip": ip, "x-forwarded-for": uniqueEmail("x") });
      for (let i = 0; i < 20; i += 1) {
        expect(await h.requestLink(uniqueEmail("nadie"), from("192.0.2.1"))).toBe(202);
      }

      const email = uniqueEmail("bloqueado");
      for (let i = 0; i < 6; i += 1) {
        expect(await h.requestLink(email, from("192.0.2.1"))).toBe(429);
      }
      // La IP bloqueada no gastó el cupo del correo.
      for (let i = 0; i < 5; i += 1) {
        expect(await h.requestLink(email, from("192.0.2.2"))).toBe(202);
      }
    });
  });
});
