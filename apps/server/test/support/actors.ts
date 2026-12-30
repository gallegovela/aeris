// Actores de prueba. Este resolutor solo existe en los tests: la aplicación no
// tiene ninguna forma de fijar el actor desde fuera.
import type { Actor, Enrollment, MembershipStatus } from "@aeris/shared";
import type { ActorResolver } from "../../src/http/authorize.js";

export function testResolver(actors: Record<string, Actor>): ActorResolver {
  return async (c) => actors[c.req.header("x-test-actor") ?? ""] ?? null;
}

export function memberActor(
  options: {
    role?: "resident" | "tutor" | "admin";
    status?: MembershipStatus;
    hospitalId?: string;
    membershipId?: string;
    accountId?: string;
    enrollments?: Enrollment[];
  } = {},
): Actor {
  const role = options.role ?? "resident";
  const enrollments =
    options.enrollments ??
    (role === "admin" ? [] : [{ itineraryId: "itinerary-1", courseId: "course-1", role }]);
  return {
    accountId: options.accountId ?? `account-${role}`,
    platformRoles: [],
    membership: {
      id: options.membershipId ?? `membership-${role}`,
      hospitalId: options.hospitalId ?? "hospital-1",
      isAdmin: role === "admin",
      status: options.status ?? "active",
      enrollments,
    },
    needsHospitalChoice: false,
    platformView: null,
  };
}

export function platformActor(accountId = "account-platform"): Actor {
  return {
    accountId,
    platformRoles: ["platform_admin"],
    membership: null,
    needsHospitalChoice: false,
    platformView: null,
  };
}

/** Plataforma sin membresía que ha elegido ese hospital. */
export function platformViewActor(hospitalId: string, accountId?: string): Actor {
  return { ...platformActor(accountId), platformView: { hospitalId } };
}
