import { setTimeout as sleep } from "node:timers/promises";
import { assertNotLastAdmin, membership } from "@aeris/db";
import { DomainError } from "@aeris/shared";
import { and, eq, inArray } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { type Fixture, withFixture } from "./support/fixtures.js";

const ROUNDS = 20;

/** Barrera para dos participantes. */
function barrier(): () => Promise<void> {
  let waiting = 2;
  let release = () => {};
  const open = new Promise<void>((resolve) => {
    release = resolve;
  });
  return () => {
    waiting -= 1;
    if (waiting === 0) release();
    return open;
  };
}

/** Dos transacciones simultáneas, cada una quita a un administrador. */
function removeBoth(f: Fixture, targets: [string, string]) {
  const meet = barrier();
  return Promise.allSettled(
    targets.map((target) =>
      f.db.transaction(async (tx) => {
        // Antes del bloqueo: después sería un interbloqueo del propio test.
        await meet();
        await assertNotLastAdmin(tx, f.hospitalId, target, "suspend");
        await sleep(50);
        await tx.update(membership).set({ status: "suspended" }).where(eq(membership.id, target));
      }),
    ),
  );
}

const activeAdmins = (f: Fixture) =>
  f.db
    .select({ id: membership.id })
    .from(membership)
    .where(
      and(
        eq(membership.hospitalId, f.hospitalId),
        eq(membership.isAdmin, true),
        eq(membership.status, "active"),
      ),
    );

const restore = (f: Fixture, ids: string[]) =>
  f.db
    .update(membership)
    .set({ status: "active", isAdmin: true })
    .where(inArray(membership.id, ids));

const lastAdmin = (result: PromiseSettledResult<void>) =>
  result.status === "rejected" &&
  result.reason instanceof DomainError &&
  result.reason.code === "LastAdmin";

describe("último administrador con concurrencia", () => {
  // Cubre: CA-REG-10
  it("con un solo administrador ninguna petición lo quita", async () => {
    await withFixture(async (f) => {
      const [first = "", second = ""] = f.adminMembershipIds;
      await f.db.update(membership).set({ status: "suspended" }).where(eq(membership.id, second));

      for (let round = 0; round < ROUNDS; round += 1) {
        const results = await removeBoth(f, [first, first]);

        expect(results.filter(lastAdmin)).toHaveLength(2);
        expect(await activeAdmins(f)).toEqual([{ id: first }]);
      }
    });
  });

  // Cubre: CA-REG-09, CA-REG-10. Falla si falta `FOR UPDATE`.
  it("dos administradores que se quitan a la vez: solo uno lo consigue", async () => {
    await withFixture(async (f) => {
      const [first = "", second = ""] = f.adminMembershipIds;

      for (let round = 0; round < ROUNDS; round += 1) {
        const results = await removeBoth(f, [first, second]);

        expect(results.filter((result) => result.status === "fulfilled")).toHaveLength(1);
        // El rechazo lo lanza la función, no el disparador (`23514`).
        expect(results.filter(lastAdmin)).toHaveLength(1);
        expect(await activeAdmins(f)).toHaveLength(1);
        await restore(f, [first, second]);
      }
    });
  });
});
