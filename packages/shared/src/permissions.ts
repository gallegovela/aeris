// RBAC (RF-REG-01): rol × estado × propiedad × hospital.
export type Role = "resident" | "tutor" | "admin";
export type MembershipStatus = "pending" | "active" | "rejected" | "suspended";

export type Actor = {
  accountId: string;
  platformRoles: "platform_admin"[];
  /** La del hospital activo, con cualquier estado. */
  membership: { id: string; hospitalId: string; role: Role; status: MembershipStatus } | null;
  /** Tiene membresías activas y la sesión no ha elegido hospital. */
  needsHospitalChoice: boolean;
};

export type Resource = { hospitalId?: string; ownerMembershipId?: string };

export type PermissionRule =
  | { scope: "platform" }
  | { scope: "hospital"; roles: readonly Role[]; ownOnly?: readonly Role[] };

const platform = { scope: "platform" } as const;
const everyone = ["resident", "tutor", "admin"] as const;
const staff = ["tutor", "admin"] as const;
const admin = ["admin"] as const;
const resident = ["resident"] as const;

const hospital = <R extends readonly Role[]>(roles: R) => ({ scope: "hospital", roles }) as const;
const own = <R extends readonly Role[], O extends readonly Role[]>(roles: R, ownOnly: O) =>
  ({ scope: "hospital", roles, ownOnly }) as const;

export const PERMISSIONS = {
  "hospital.manage": platform,
  "platform.roles": platform,
  "profile.list": hospital(admin),
  "profile.approve": hospital(admin),
  "profile.reject": hospital(admin),
  "profile.suspend": hospital(admin),
  "profile.reactivate": hospital(admin),
  "profile.updateRole": hospital(admin),
  "profile.updateOwn": own(everyone, everyone),
  // El servicio de `modules` limita al residente a los publicados asignados.
  "module.read": hospital(everyone),
  "module.write": hospital(staff),
  "module.publish": hospital(staff),
  "question.write": hospital(staff),
  "case.write": hospital(staff),
  "study.use": own(everyone, everyone),
  "attempt.use": own(everyone, everyone),
  "case.decide": own(everyone, everyone),
  "progress.read": own(everyone, everyone),
  "tracking.read": hospital(staff),
  "achievement.create": own(resident, resident),
  "achievement.read": own(everyone, resident),
  "achievement.review": hospital(staff),
  "ranking.read": hospital(everyone),
  "rubric.write": hospital(admin),
  // `files` añade la comprobación de titular para justificantes.
  "file.read": hospital(everyone),
} as const satisfies Record<string, PermissionRule>;

export type Action = keyof typeof PERMISSIONS;

export type Decision = "allow" | "forbidden" | "not_active" | "not_found" | "no_hospital";

export function decide(actor: Actor, action: Action, resource?: Resource): Decision {
  const rule: PermissionRule = PERMISSIONS[action];
  if (rule.scope === "platform") {
    return actor.platformRoles.includes("platform_admin") ? "allow" : "forbidden";
  }
  const { membership } = actor;
  if (!membership) return actor.needsHospitalChoice ? "no_hospital" : "forbidden";
  if (membership.status !== "active") return "not_active";
  if (resource?.hospitalId !== undefined && resource.hospitalId !== membership.hospitalId) {
    return "not_found";
  }
  if (!rule.roles.includes(membership.role)) return "forbidden";
  if (
    rule.ownOnly?.includes(membership.role) &&
    resource?.ownerMembershipId !== undefined &&
    resource.ownerMembershipId !== membership.id
  ) {
    return "not_found";
  }
  return "allow";
}

export function can(actor: Actor, action: Action, resource?: Resource): boolean {
  return decide(actor, action, resource) === "allow";
}
