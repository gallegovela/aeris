// Cubre: CA-NAV-10
import type { MeResponse } from "@aeris/shared";
import { describe, expect, it } from "vitest";
import { campusRole, displayName, membershipRoles, ROLE_LABELS } from "./roles";

type Membership = NonNullable<MeResponse["membership"]>;

const enrollment = (role: "resident" | "tutor"): Membership["enrollments"][number] => ({
  itineraryId: "i",
  itineraryName: "Itinerario ficticio",
  courseId: role,
  courseName: "R1",
  role,
  joinDate: null,
});

const membership = (over: Partial<Membership> = {}): Membership => ({
  id: "m",
  hospitalId: "h",
  alias: "Alias ficticio",
  isAdmin: false,
  status: "active",
  enrollments: [],
  ...over,
});

const account = { email: "ficticio@fixture.example", firstName: "Nombre", lastName: "Ficticio" };

describe("membershipRoles", () => {
  it("devuelve la suma de roles sin `member`", () => {
    const me = {
      membership: membership({
        isAdmin: true,
        enrollments: [enrollment("tutor"), enrollment("resident")],
      }),
    };
    expect(membershipRoles(me)).toEqual(["admin", "tutor", "resident"]);
  });

  it("es [] sin membresía o suspendida", () => {
    expect(membershipRoles({ membership: null })).toEqual([]);
    expect(
      membershipRoles({ membership: membership({ isAdmin: true, status: "suspended" }) }),
    ).toEqual([]);
  });
});

describe("campusRole", () => {
  const all = membership({
    isAdmin: true,
    enrollments: [enrollment("tutor"), enrollment("resident")],
  });

  it("manda el mayor", () => {
    expect(campusRole({ membership: all, platformRoles: ["platform_admin"] })).toBe(
      "platform_admin",
    );
    expect(campusRole({ membership: all, platformRoles: [] })).toBe("admin");
    expect(
      campusRole({
        membership: membership({ enrollments: [enrollment("resident"), enrollment("tutor")] }),
        platformRoles: [],
      }),
    ).toBe("tutor");
    expect(
      campusRole({
        membership: membership({ enrollments: [enrollment("resident")] }),
        platformRoles: [],
      }),
    ).toBe("resident");
  });

  it("es null sin ninguno", () => {
    expect(campusRole({ membership: membership(), platformRoles: [] })).toBeNull();
    expect(campusRole({ membership: null, platformRoles: [] })).toBeNull();
  });

  it("tiene etiqueta en español", () => {
    expect(ROLE_LABELS.platform_admin).toBe("Administrador de plataforma");
  });
});

describe("displayName", () => {
  it("usa el alias, después nombre y apellidos y después el correo", () => {
    expect(displayName({ account, membership: membership() })).toBe("Alias ficticio");
    expect(displayName({ account, membership: null })).toBe("Nombre Ficticio");
    expect(
      displayName({ account: { ...account, firstName: null, lastName: null }, membership: null }),
    ).toBe(account.email);
  });
});
