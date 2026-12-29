// Actores de prueba. Este resolutor solo existe en los tests: la aplicación no
// tiene ninguna forma de fijar el actor desde fuera.
import type { Actor, MembershipStatus, Role } from "@aeris/shared";
import type { ActorResolver } from "../../src/http/authorize.js";

export function testResolver(actors: Record<string, Actor>): ActorResolver {
  return async (c) => actors[c.req.header("x-test-actor") ?? ""] ?? null;
}

export function memberActor(
  options: {
    role?: Role;
    status?: MembershipStatus;
    hospitalId?: string;
    membershipId?: string;
    accountId?: string;
  } = {},
): Actor {
  const role = options.role ?? "resident";
  return {
    accountId: options.accountId ?? `account-${role}`,
    platformRoles: [],
    membership: {
      id: options.membershipId ?? `membership-${role}`,
      hospitalId: options.hospitalId ?? "hospital-1",
      role,
      status: options.status ?? "active",
    },
    needsHospitalChoice: false,
  };
}

export function platformActor(accountId = "account-platform"): Actor {
  return {
    accountId,
    platformRoles: ["platform_admin"],
    membership: null,
    needsHospitalChoice: false,
  };
}
