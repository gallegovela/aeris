// Cubre: CA-MOD-01, CA-MOD-05, CA-MOD-06
import { describe, expect, it } from "vitest";
import { moduleAccess, type ModuleTarget } from "./modules.js";
import type { Actor, MembershipStatus } from "./permissions.js";

const target = (change: Partial<ModuleTarget> = {}): ModuleTarget => ({
  hospitalId: "h1",
  itineraryId: "i1",
  published: true,
  courseIds: ["r1"],
  residentIds: [],
  ...change,
});

function actor(options: {
  role?: "resident" | "tutor";
  admin?: boolean;
  courseId?: string;
  itineraryId?: string;
  status?: MembershipStatus;
}): Actor {
  const { role, admin = false, courseId = "r1", itineraryId = "i1", status = "active" } = options;
  return {
    accountId: "a1",
    platformRoles: [],
    membership: {
      id: "m1",
      hospitalId: "h1",
      isAdmin: admin,
      status,
      enrollments: role ? [{ role, courseId, itineraryId }] : [],
    },
    needsHospitalChoice: false,
    platformView: null,
  };
}

const platformView: Actor = {
  accountId: "p1",
  platformRoles: ["platform_admin"],
  membership: null,
  needsHospitalChoice: false,
  platformView: { hospitalId: "h1" },
};

const NONE = { visible: false, staff: false, canEdit: false, asResident: false };
const RESIDENT = { visible: true, staff: false, canEdit: false, asResident: true };
const EDITOR = { visible: true, staff: true, canEdit: true, asResident: false };

describe("moduleAccess", () => {
  const resident = actor({ role: "resident" });
  const moved = actor({ role: "resident", courseId: "r2" });

  it("residente: publicado y asignado a su curso o a él", () => {
    expect(moduleAccess(resident, target(), false)).toEqual(RESIDENT);
    expect(moduleAccess(moved, target({ residentIds: ["m1"] }), false)).toEqual(RESIDENT);
    expect(moduleAccess(moved, target(), false)).toEqual(NONE);
  });

  it("residente: lo que empezó, aunque cambie de curso", () => {
    expect(moduleAccess(moved, target(), true)).toEqual(RESIDENT);
  });

  it("un borrador no lo ve el residente, ni habiéndolo empezado", () => {
    expect(moduleAccess(resident, target({ published: false }), true)).toEqual(NONE);
  });

  it("sin inscripción de residente, haberlo empezado no basta", () => {
    expect(moduleAccess(actor({}), target(), true)).toEqual(NONE);
  });

  it("tutor: los de sus itinerarios, borradores incluidos", () => {
    const tutor = actor({ role: "tutor" });

    expect(moduleAccess(tutor, target({ published: false }), false)).toEqual(EDITOR);
    expect(moduleAccess(tutor, target({ itineraryId: "i2" }), false)).toEqual(NONE);
  });

  it("administrador: todos los del hospital", () => {
    const admin = actor({ admin: true });

    expect(moduleAccess(admin, target({ itineraryId: "i2", published: false }), false)).toEqual(
      EDITOR,
    );
  });

  it("consulta de plataforma: ve como el administrador y no edita", () => {
    expect(moduleAccess(platformView, target({ published: false }), false)).toEqual({
      ...EDITOR,
      canEdit: false,
    });
  });

  it("otro hospital o perfil suspendido: nada", () => {
    const admin = actor({ admin: true });
    const suspended = actor({ admin: true, role: "tutor", status: "suspended" });

    expect(moduleAccess(admin, target({ hospitalId: "h2" }), true)).toEqual(NONE);
    expect(moduleAccess(platformView, target({ hospitalId: "h2" }), true)).toEqual(NONE);
    expect(moduleAccess(suspended, target(), true)).toEqual(NONE);
  });
});
