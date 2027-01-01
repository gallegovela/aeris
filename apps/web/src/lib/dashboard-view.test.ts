import type { MeResponse } from "@aeris/shared";
import { describe, expect, it } from "vitest";
import { dashboardView } from "./dashboard-view";

type Membership = NonNullable<MeResponse["membership"]>;

const enrollment = (role: "resident" | "tutor"): Membership["enrollments"][number] => ({
  itineraryId: "i",
  itineraryName: "Itinerario ficticio",
  courseId: role,
  courseName: "R1",
  role,
  joinDate: null,
});

const membership = (roles: ("resident" | "tutor")[], isAdmin = false): Membership => ({
  id: "m",
  hospitalId: "h",
  alias: "Alias ficticio",
  isAdmin,
  status: "active",
  enrollments: roles.map(enrollment),
});

const hospital = { id: "h", name: "Hospital ficticio", slug: "h" };
const view = (mine: Membership | null, platform = false, chosen = true) =>
  dashboardView({
    membership: mine,
    platformRoles: platform ? ["platform_admin"] : [],
    hospital: chosen ? hospital : null,
  });

// Cubre: CA-DSH-01
describe("panel del rol mayor", () => {
  it("rol mayor: plataforma sobre administrador, con el del hospital debajo", () => {
    expect(view(membership(["tutor"], true), true)).toEqual({ platform: true, panel: "admin" });
    expect(view(null, true)).toEqual({ platform: true, panel: "admin" });
    expect(view(null, true, false)).toEqual({ platform: true, panel: null });
  });

  it("rol mayor: administrador sobre tutor y tutor sobre residente", () => {
    expect(view(membership(["tutor", "resident"], true)).panel).toBe("admin");
    expect(view(membership(["resident", "tutor"])).panel).toBe("tutor");
    expect(view(membership(["resident"])).panel).toBe("resident");
  });

  it("sin roles, sin membresía o suspendido no hay panel", () => {
    expect(view(membership([])).panel).toBeNull();
    expect(view(null).panel).toBeNull();
    expect(view({ ...membership([], true), status: "suspended" }).panel).toBeNull();
  });
});
