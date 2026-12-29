import { type Actor, DomainError, type MembershipStatus } from "@aeris/shared";
import { describe, expect, it } from "vitest";
import { asOwner } from "./index.js";

const actor = (status: MembershipStatus): Actor => ({
  accountId: "account",
  platformRoles: [],
  membership: { id: "me", hospitalId: "h1", role: "resident", status },
  needsHospitalChoice: false,
});

const rejection = (who: Actor): unknown => {
  try {
    asOwner(who);
  } catch (error) {
    return error;
  }
  return undefined;
};

// Cubre: CA-REG-05
describe("asOwner", () => {
  it("toma el titular de la membresía activa del actor", () => {
    expect(asOwner(actor("active"))).toEqual({ hospitalId: "h1", ownerMembershipId: "me" });
  });

  it("rechaza a quien no tiene membresía, aunque sea de plataforma", () => {
    const error = rejection({
      ...actor("active"),
      membership: null,
      platformRoles: ["platform_admin"],
    });

    expect(error).toBeInstanceOf(DomainError);
    expect(error).toMatchObject({ code: "Forbidden" });
  });

  it.each(["pending", "rejected", "suspended"] as const)("rechaza un perfil %s", (status) => {
    expect(rejection(actor(status))).toMatchObject({ code: "ProfileNotActive" });
  });
});
