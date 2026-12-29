import { assertNotLastAdmin, isMinAdminViolation, membership } from "@aeris/db";
import { DomainError } from "@aeris/shared";
import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { type Fixture, withFixture } from "./support/fixtures.js";

const suspend = (f: Fixture, id: string) =>
  f.db.transaction(async (tx) => {
    await assertNotLastAdmin(tx, f.hospitalId, id, "suspend");
    await tx.update(membership).set({ status: "suspended" }).where(eq(membership.id, id));
  });

const statusOf = async (f: Fixture, id: string) => {
  const [row] = await f.db.select().from(membership).where(eq(membership.id, id));
  return row?.status;
};

// Cubre: CA-REG-09, CA-PLAT-09
describe("assertNotLastAdmin", () => {
  it("permite suspender a uno de dos y rechaza quitar al último", async () => {
    await withFixture(async (f) => {
      const [first = "", second = ""] = f.adminMembershipIds;

      await suspend(f, second);
      expect(await statusOf(f, second)).toBe("suspended");

      for (const change of ["suspend", "role", "remove"] as const) {
        const attempt = f.db.transaction((tx) =>
          assertNotLastAdmin(tx, f.hospitalId, first, change),
        );
        await expect(attempt).rejects.toBeInstanceOf(DomainError);
        await expect(
          f.db.transaction((tx) => assertNotLastAdmin(tx, f.hospitalId, first, change)),
        ).rejects.toMatchObject({ code: "LastAdmin", status: 409 });
      }
      expect(await statusOf(f, first)).toBe("active");
    });
  });

  it("no hace nada con quien no es administrador activo", async () => {
    await withFixture(async (f) => {
      await expect(
        f.db.transaction((tx) =>
          assertNotLastAdmin(tx, f.hospitalId, f.ownerMembershipId, "suspend"),
        ),
      ).resolves.toBeUndefined();
    });
  });

  it("reconoce el rechazo del disparador si se omite la función", async () => {
    await withFixture(async (f) => {
      const [first = "", second = ""] = f.adminMembershipIds;
      await suspend(f, second);

      const error: unknown = await f.db
        .transaction((tx) =>
          tx.update(membership).set({ status: "suspended" }).where(eq(membership.id, first)),
        )
        .then(
          () => null,
          (reason: unknown) => reason,
        );

      expect(isMinAdminViolation(error)).toBe(true);
      expect(isMinAdminViolation(new Error("otro"))).toBe(false);
      expect(await statusOf(f, first)).toBe("active");
    });
  });
});
