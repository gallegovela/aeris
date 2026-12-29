import { enrollment } from "@aeris/db";
import { type Actor, decide } from "@aeris/shared";
import { eq } from "drizzle-orm";
import { Hono } from "hono";
import { describe, expect, it } from "vitest";
import { sessionResolver } from "../src/auth/session.js";
import { type Harness, uniqueEmail, withAuth } from "./support/auth.js";

/** El actor que construye la sesión real para esa cookie. */
async function actorOf(h: Harness, cookie: string): Promise<Actor> {
  const resolve = sessionResolver({ db: h.db, now: () => h.clock.now });
  const app = new Hono();
  app.get("/", async (c) => c.json(await resolve(c)));
  const response = await app.request("/", { headers: { cookie } });
  return (await response.json()) as Actor;
}

// Cubre: CA-CUR-06
describe("curso actual del actor", () => {
  it("el residente que cumple aniversario sale del alcance de su tutor", async () => {
    await withAuth(async (h) => {
      const valme = await h.hospital("valme");
      const tutor = uniqueEmail("tutor");
      const resident = uniqueEmail("residente");
      await h.addMember(valme.id, tutor, { tutor: ["R1", "R2"] });
      const { membershipId } = await h.addMember(valme.id, resident, { resident: "R2" });
      await h.db
        .update(enrollment)
        .set({ joinDate: "2025-07-01" })
        .where(eq(enrollment.membershipId, membershipId));

      async function seenByTutor() {
        const who = await actorOf(h, await h.signIn(resident));
        const reviewer = await actorOf(h, await h.signIn(tutor));
        return decide(reviewer, "tracking.read", {
          hospitalId: valme.id,
          ownerMembershipId: membershipId,
          courseIds: who.membership?.enrollments.map((e) => e.courseId),
        });
      }

      h.clock.now = new Date("2026-06-30T10:00:00Z");
      expect(await seenByTutor()).toBe("allow");
      h.clock.now = new Date("2026-07-01T10:00:00Z");
      expect(await seenByTutor()).toBe("not_found");
    });
  });
});
