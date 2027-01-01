// RBAC (RF-REG-01, RF-CUR-04): rol × estado × propiedad × hospital × curso o itinerario.
import type { CourseRef } from "./course.js";
import { type Enrollment, type Grant, validateGrant } from "./enrollment.js";

/** `member`: toda membresía. */
export type Role = "resident" | "tutor" | "admin" | "member";
export type MembershipStatus = "active" | "suspended";

export type Actor = {
  accountId: string;
  platformRoles: "platform_admin"[];
  /** La del hospital activo, con cualquier estado. Inscripciones con el curso ACTUAL. */
  membership: {
    id: string;
    hospitalId: string;
    isAdmin: boolean;
    status: MembershipStatus;
    enrollments: readonly Enrollment[];
  } | null;
  /** Tiene membresías activas y la sesión no ha elegido hospital. */
  needsHospitalChoice: boolean;
  /**
   * Hospital de la sesión cuando la cuenta tiene el rol de plataforma, sea o no
   * miembro. No es una membresía: solo abre las lecturas de `PLATFORM_READS`.
   */
  platformView: { hospitalId: string } | null;
};

export type Resource = {
  hospitalId?: string;
  ownerMembershipId?: string;
  /** Contenido. */
  itineraryId?: string;
  /**
   * Datos de una persona: cursos ACTUALES como residente. En datos de un
   * itinerario, solo el curso en ese itinerario; en logros, todos.
   */
  courseIds?: readonly string[];
};

export type PermissionRule =
  | { scope: "platform" }
  | {
      scope: "hospital";
      roles: readonly Role[];
      ownOnly?: readonly Role[];
      within?: "course" | "itinerary";
      notOwn?: boolean;
    };

type HospitalRule = Extract<PermissionRule, { scope: "hospital" }>;

const platform = { scope: "platform" } as const;
const everyone = ["resident", "tutor", "admin"] as const;
const staff = ["tutor", "admin"] as const;
const admin = ["admin"] as const;
const member = ["member"] as const;
const resident = ["resident"] as const;

const hospital = (
  roles: readonly Role[],
  limits: Omit<HospitalRule, "scope" | "roles"> = {},
): HospitalRule => ({ scope: "hospital", roles, ...limits });
const own = (roles: readonly Role[], ownOnly: readonly Role[]) => hospital(roles, { ownOnly });

export const PERMISSIONS = {
  "hospital.manage": platform,
  "platform.roles": platform,
  "profile.list": hospital(admin),
  "profile.suspend": hospital(admin),
  "profile.reactivate": hospital(admin),
  "profile.updateRole": hospital(admin),
  "profile.updateOwn": own(member, member),
  // Además, `canInvite` decide qué se puede conceder.
  "invitation.create": hospital(staff),
  "course.list": hospital(staff),
  "course.read": hospital(staff, { within: "course" }),
  "course.manage": hospital(staff, { within: "course" }),
  "enrollment.create": hospital(admin),
  "dashboard.admin": hospital(admin),
  "dashboard.tutor": hospital(["tutor"]),
  "dashboard.platform": platform,
  // El servicio de `modules` limita al residente a los publicados asignados.
  "module.read": hospital(everyone, { within: "itinerary" }),
  "module.write": hospital(staff, { within: "itinerary" }),
  "module.publish": hospital(staff, { within: "itinerary" }),
  "question.read": hospital(staff, { within: "itinerary" }),
  "question.write": hospital(staff, { within: "itinerary" }),
  "case.read": hospital(staff, { within: "itinerary" }),
  "case.write": hospital(staff, { within: "itinerary" }),
  "study.use": own(everyone, everyone),
  "attempt.use": own(everyone, everyone),
  "case.decide": own(everyone, everyone),
  "progress.read": own(everyone, everyone),
  "tracking.read": hospital(staff, { within: "course" }),
  "achievement.create": own(resident, resident),
  "achievement.read": hospital(everyone, { ownOnly: resident, within: "course" }),
  "achievement.review": hospital(staff, { within: "course", notOwn: true }),
  "ranking.read": hospital(everyone, { within: "itinerary" }),
  "rubric.write": hospital(admin),
  // Sin `within`: una imagen no es de un itinerario hasta que un contenido la usa.
  "image.upload": hospital(staff),
  // `files` añade la comprobación de titular para justificantes.
  "file.read": hospital(everyone),
} as const satisfies Record<string, PermissionRule>;

export type Action = keyof typeof PERMISSIONS;

/** Lecturas de hospital que alcanza el rol de plataforma. Lista cerrada: todo lo demás se deniega. */
export const PLATFORM_READS = [
  "profile.list",
  "course.list",
  "course.read",
  "module.read",
  "question.read",
  "case.read",
  "tracking.read",
  "achievement.read",
  "ranking.read",
  "file.read",
  "dashboard.admin",
] as const satisfies readonly Action[];

export type ReadScope = { hospitalId: string; membershipId: string | null; asAdmin: boolean };

/** El hospital que se consulta con el rol de plataforma. */
function platformViewOf(actor: Actor): Actor["platformView"] {
  return actor.platformRoles.includes("platform_admin") ? actor.platformView : null;
}

/** De qué hospital se lee y si se ve como su administrador. `null`: de ninguno. */
export function readScope(actor: Actor): ReadScope | null {
  const { membership } = actor;
  const view = platformViewOf(actor);
  if (view) {
    return { hospitalId: view.hospitalId, membershipId: membership?.id ?? null, asAdmin: true };
  }
  if (!membership || membership.status !== "active") return null;
  return {
    hospitalId: membership.hospitalId,
    membershipId: membership.id,
    asAdmin: membership.isAdmin,
  };
}

export type Decision = "allow" | "forbidden" | "not_active" | "not_found" | "no_hospital";

type Membership = NonNullable<Actor["membership"]>;

export function rolesOf(membership: Membership): Role[] {
  const roles: Role[] = ["member"];
  if (membership.isAdmin) roles.push("admin");
  if (membership.enrollments.some((e) => e.role === "tutor")) roles.push("tutor");
  if (membership.enrollments.some((e) => e.role === "resident")) roles.push("resident");
  return roles;
}

const coursesAs = (membership: Pick<Membership, "enrollments">, role: Enrollment["role"]) =>
  membership.enrollments.filter((e) => e.role === role).map((e) => e.courseId);

const itinerariesAs = (membership: Membership, role: Enrollment["role"]) =>
  membership.enrollments.filter((e) => e.role === role).map((e) => e.itineraryId);

/** Los de tutor menos aquellos en los que hoy es residente (tras un aniversario). */
export function effectiveTutorCourses(membership: Pick<Membership, "enrollments">): string[] {
  const asResident = new Set(coursesAs(membership, "resident"));
  return coursesAs(membership, "tutor").filter((id) => !asResident.has(id));
}

/** Para filtrar listados. */
export function tutorScope(actor: Actor): { courseIds: string[]; itineraryIds: string[] } {
  const { membership } = actor;
  if (!membership) return { courseIds: [], itineraryIds: [] };
  return {
    courseIds: effectiveTutorCourses(membership),
    itineraryIds: [...new Set(itinerariesAs(membership, "tutor"))],
  };
}

/** Administrador activo: todos; tutor activo: su alcance; resto: ninguno. */
export function managedCourseIds(actor: Actor, courses: readonly CourseRef[]): string[] {
  const scope = readScope(actor);
  if (!scope) return [];
  if (scope.asAdmin) return courses.map((course) => course.id);
  return tutorScope(actor).courseIds;
}

export function canInvite(actor: Actor, grant: Grant): boolean {
  const { membership } = actor;
  if (!membership || membership.status !== "active" || !validateGrant(grant)) return false;
  if (membership.isAdmin) return true;
  const courses = effectiveTutorCourses(membership);
  return (
    !grant.admin &&
    grant.courses.length > 0 &&
    grant.courses.every((c) => c.role === "resident" && courses.includes(c.courseId))
  );
}

/** ¿Este rol del actor alcanza el recurso? */
function reaches(
  membership: Membership,
  role: Role,
  rule: HospitalRule,
  resource: Resource | undefined,
): boolean {
  const mine = resource?.ownerMembershipId === membership.id;
  if (rule.ownOnly?.includes(role) && resource?.ownerMembershipId !== undefined && !mine) {
    return false;
  }
  if (!resource || (role !== "tutor" && role !== "resident")) return true;
  if (rule.within === "course" && role === "tutor" && !mine) {
    const courses = effectiveTutorCourses(membership);
    return resource.courseIds?.some((id) => courses.includes(id)) ?? false;
  }
  if (rule.within === "itinerary") {
    const { itineraryId } = resource;
    return itineraryId !== undefined && itinerariesAs(membership, role).includes(itineraryId);
  }
  return true;
}

export function decide(actor: Actor, action: Action, resource?: Resource): Decision {
  const rule: PermissionRule = PERMISSIONS[action];
  if (rule.scope === "platform") {
    return actor.platformRoles.includes("platform_admin") ? "allow" : "forbidden";
  }
  const view = platformViewOf(actor);
  if (view && (PLATFORM_READS as readonly Action[]).includes(action)) {
    const foreign = resource?.hospitalId !== undefined && resource.hospitalId !== view.hospitalId;
    return foreign ? "not_found" : "allow";
  }
  const { membership } = actor;
  if (!membership) return actor.needsHospitalChoice ? "no_hospital" : "forbidden";
  if (membership.status !== "active") return "not_active";
  if (resource?.hospitalId !== undefined && resource.hospitalId !== membership.hospitalId) {
    return "not_found";
  }
  const roles = rolesOf(membership).filter((role) => rule.roles.includes(role));
  if (roles.length === 0) return "forbidden";
  if (rule.notOwn && resource?.ownerMembershipId === membership.id) return "forbidden";
  // Basta que uno de sus roles lo permita.
  return roles.some((role) => reaches(membership, role, rule, resource)) ? "allow" : "not_found";
}

export function can(actor: Actor, action: Action, resource?: Resource): boolean {
  return decide(actor, action, resource) === "allow";
}
