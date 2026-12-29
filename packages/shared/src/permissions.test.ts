import { describe, expect, it } from "vitest";
import {
  type Action,
  type Actor,
  can,
  decide,
  type MembershipStatus,
  PERMISSIONS,
  type Role,
} from "./permissions.js";

const roles: Role[] = ["resident", "tutor", "admin"];

const actor = (role: Role, status: MembershipStatus = "active"): Actor => ({
  accountId: "account",
  platformRoles: [],
  membership: { id: "me", hospitalId: "h1", role, status },
  needsHospitalChoice: false,
});

const platformAdmin: Actor = {
  accountId: "platform",
  platformRoles: ["platform_admin"],
  membership: null,
  needsHospitalChoice: false,
};

// Matriz del diseño: [roles permitidos, roles limitados a lo propio].
const R = "resident";
const T = "tutor";
const A = "admin";
const MATRIX: Record<Action, { roles: Role[]; own: Role[] } | "platform"> = {
  "hospital.manage": "platform",
  "platform.roles": "platform",
  "profile.list": { roles: [A], own: [] },
  "profile.approve": { roles: [A], own: [] },
  "profile.reject": { roles: [A], own: [] },
  "profile.suspend": { roles: [A], own: [] },
  "profile.reactivate": { roles: [A], own: [] },
  "profile.updateRole": { roles: [A], own: [] },
  "profile.updateOwn": { roles: [R, T, A], own: [R, T, A] },
  "module.read": { roles: [R, T, A], own: [] },
  "module.write": { roles: [T, A], own: [] },
  "module.publish": { roles: [T, A], own: [] },
  "question.write": { roles: [T, A], own: [] },
  "case.write": { roles: [T, A], own: [] },
  "study.use": { roles: [R, T, A], own: [R, T, A] },
  "attempt.use": { roles: [R, T, A], own: [R, T, A] },
  "case.decide": { roles: [R, T, A], own: [R, T, A] },
  "progress.read": { roles: [R, T, A], own: [R, T, A] },
  "tracking.read": { roles: [T, A], own: [] },
  "achievement.create": { roles: [R], own: [R] },
  "achievement.read": { roles: [R, T, A], own: [R] },
  "achievement.review": { roles: [T, A], own: [] },
  "ranking.read": { roles: [R, T, A], own: [] },
  "rubric.write": { roles: [A], own: [] },
  "file.read": { roles: [R, T, A], own: [] },
};

const actions = Object.keys(PERMISSIONS) as Action[];
const hospitalActions = actions.filter((action) => MATRIX[action] !== "platform");

// Cubre: CA-REG-06, CA-REG-11
describe("matriz de permisos", () => {
  it("cubre exactamente las acciones declaradas", () => {
    expect(Object.keys(MATRIX).sort()).toEqual([...actions].sort());
  });

  it.each(actions)("%s", (action) => {
    const rule = MATRIX[action];
    for (const role of roles) {
      const who = actor(role);
      if (rule === "platform") {
        expect(decide(who, action)).toBe("forbidden");
        continue;
      }
      const allowed = rule.roles.includes(role);
      expect(decide(who, action)).toBe(allowed ? "allow" : "forbidden");
      expect(can(who, action)).toBe(allowed);
      expect(decide(who, action, { hospitalId: "h1", ownerMembershipId: "me" })).toBe(
        allowed ? "allow" : "forbidden",
      );
      if (allowed) {
        expect(decide(who, action, { ownerMembershipId: "other" })).toBe(
          rule.own.includes(role) ? "not_found" : "allow",
        );
      }
    }
    expect(decide(platformAdmin, action)).toBe(rule === "platform" ? "allow" : "forbidden");
  });

  it("pendiente, rechazado y suspendido no están activos", () => {
    for (const status of ["pending", "rejected", "suspended"] as const) {
      for (const action of hospitalActions) {
        for (const role of roles) expect(decide(actor(role, status), action)).toBe("not_active");
      }
    }
  });

  it("un recurso de otro hospital no existe", () => {
    for (const action of hospitalActions) {
      expect(decide(actor("admin"), action, { hospitalId: "h2" })).toBe("not_found");
    }
  });

  it("sin membresía pide elegir hospital solo si tiene alguno", () => {
    const nobody: Actor = { ...platformAdmin, platformRoles: [] };
    expect(decide(nobody, "module.read")).toBe("forbidden");
    expect(decide({ ...nobody, needsHospitalChoice: true }, "module.read")).toBe("no_hospital");
  });
});
