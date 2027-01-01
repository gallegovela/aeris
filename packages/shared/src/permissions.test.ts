import { describe, expect, it } from "vitest";
import type { Enrollment, EnrollmentRole } from "./enrollment.js";
import {
  type Action,
  type Actor,
  can,
  canInvite,
  decide,
  managedCourseIds,
  type MembershipStatus,
  PERMISSIONS,
  PLATFORM_READS,
  readScope,
  tutorScope,
} from "./permissions.js";

/** Curso `n` del itinerario `it`. */
const at = (n: number, role: EnrollmentRole, it = "a"): Enrollment => ({
  itineraryId: it,
  courseId: `${it}${n}`,
  role,
});

const member = (
  enrollments: Enrollment[],
  options: { isAdmin?: boolean; status?: MembershipStatus } = {},
): Actor => ({
  accountId: "account",
  platformRoles: [],
  membership: {
    id: "me",
    hospitalId: "h1",
    isAdmin: options.isAdmin ?? false,
    status: options.status ?? "active",
    enrollments,
  },
  needsHospitalChoice: false,
  platformView: null,
});

const R ="resident";
const T = "tutor";
const A = "admin";
type Kind = typeof R | typeof T | typeof A;
const kinds: Kind[] = [R, T, A];

const actor = (kind: Kind, status: MembershipStatus = "active"): Actor =>
  member(kind === A ? [] : [at(1, kind)], { isAdmin: kind === A, status });

const platformAdmin: Actor = {
  accountId: "platform",
  platformRoles: ["platform_admin"],
  membership: null,
  needsHospitalChoice: false,
  platformView: null,
};

// Matriz del diseño: [quién puede, quién queda limitado a lo propio].
const MATRIX: Record<Action, { roles: Kind[]; own: Kind[] } | "platform"> = {
  "hospital.manage": "platform",
  "platform.roles": "platform",
  "profile.list": { roles: [A], own: [] },
  "profile.suspend": { roles: [A], own: [] },
  "profile.reactivate": { roles: [A], own: [] },
  "profile.updateRole": { roles: [A], own: [] },
  "profile.updateOwn": { roles: [R, T, A], own: [R, T, A] },
  "invitation.create": { roles: [T, A], own: [] },
  "course.list": { roles: [T, A], own: [] },
  "course.read": { roles: [T, A], own: [] },
  "course.manage": { roles: [T, A], own: [] },
  "enrollment.create": { roles: [A], own: [] },
  "dashboard.admin": { roles: [A], own: [] },
  "dashboard.tutor": { roles: [T], own: [] },
  "dashboard.platform": "platform",
  "module.read": { roles: [R, T, A], own: [] },
  "module.write": { roles: [T, A], own: [] },
  "module.publish": { roles: [T, A], own: [] },
  "question.read": { roles: [T, A], own: [] },
  "question.write": { roles: [T, A], own: [] },
  "case.read": { roles: [T, A], own: [] },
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
  "image.upload": { roles: [T, A], own: [] },
  "file.read": { roles: [R, T, A], own: [] },
};

const actions = Object.keys(PERMISSIONS) as Action[];
const hospitalActions = actions.filter((action) => MATRIX[action] !== "platform");

/** Recurso al alcance de `actor(kind)`: su itinerario y su curso. */
const reachable = { itineraryId: "a", courseIds: ["a1"] };

// Cubre: CA-REG-06, CA-REG-11
describe("matriz de permisos", () => {
  it("cubre exactamente las acciones declaradas", () => {
    expect(Object.keys(MATRIX).sort()).toEqual([...actions].sort());
  });

  it.each(actions)("%s", (action) => {
    const rule = MATRIX[action];
    for (const kind of kinds) {
      const who = actor(kind);
      if (rule === "platform") {
        expect(decide(who, action)).toBe("forbidden");
        continue;
      }
      const allowed = rule.roles.includes(kind);
      expect(decide(who, action)).toBe(allowed ? "allow" : "forbidden");
      expect(can(who, action)).toBe(allowed);
      expect(
        decide(who, action, { ...reachable, hospitalId: "h1", ownerMembershipId: "me" }),
      ).toBe(
        // Nadie revisa sus propios logros.
        allowed && action !== "achievement.review" ? "allow" : "forbidden",
      );
      if (allowed) {
        expect(decide(who, action, { ...reachable, ownerMembershipId: "other" })).toBe(
          rule.own.includes(kind) ? "not_found" : "allow",
        );
      }
    }
    expect(decide(platformAdmin, action)).toBe(rule === "platform" ? "allow" : "forbidden");
  });

  it("un suspendido no está activo", () => {
    for (const action of hospitalActions) {
      for (const kind of kinds) {
        expect(decide(actor(kind, "suspended"), action)).toBe("not_active");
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

  it("sin inscripciones ni marca de administrador solo queda lo de cualquier miembro", () => {
    const bare = member([]);
    expect(decide(bare, "profile.updateOwn")).toBe("allow");
    for (const action of hospitalActions.filter((a) => a !== "profile.updateOwn")) {
      expect(decide(bare, action)).toBe("forbidden");
    }
  });
});

// Cubre: CA-CUR-06
describe("alcance del tutor", () => {
  const tutor = member([at(1, T), at(2, T)]);
  const data = ["tracking.read", "achievement.read", "achievement.review"] as const;
  const of = (...courseIds: string[]) => ({
    hospitalId: "h1",
    ownerMembershipId: "other",
    courseIds,
  });

  it("alcanza a los residentes de sus cursos y a nadie más", () => {
    for (const action of data) {
      expect(decide(tutor, action, of("a1"))).toBe("allow");
      expect(decide(tutor, action, of("a2"))).toBe("allow");
      expect(decide(tutor, action, of("a3"))).toBe("not_found");
      // Tras el aniversario, el residente de R2 es de R3.
      expect(decide(tutor, action, of("b1"))).toBe("not_found");
      expect(decide(tutor, action, of())).toBe("not_found");
      expect(decide(tutor, action, { ownerMembershipId: "other" })).toBe("not_found");
      expect(decide(tutor, action, { ...of("a1"), hospitalId: "h2" })).toBe("not_found");
    }
    expect(tutorScope(tutor)).toEqual({ courseIds: ["a1", "a2"], itineraryIds: ["a"] });
  });

  it("el administrador alcanza todo su hospital", () => {
    const admin = member([], { isAdmin: true });
    for (const action of data) expect(decide(admin, action, of("b1"))).toBe("allow");
  });

  it("quien es hoy residente de un curso que tutoriza no alcanza a sus compañeros", () => {
    const promoted = member([at(2, T), at(2, R)]);
    for (const action of data) expect(decide(promoted, action, of("a2"))).toBe("not_found");
    expect(tutorScope(promoted).courseIds).toEqual([]);
    expect(canInvite(promoted, { admin: false, courses: [at(2, R)] })).toBe(false);
    // Sigue editando el contenido del itinerario.
    expect(decide(promoted, "module.write", { itineraryId: "a" })).toBe("allow");
    expect(tutorScope(promoted).itineraryIds).toEqual(["a"]);
    // Y ve lo suyo.
    expect(decide(promoted, "achievement.read", { ownerMembershipId: "me" })).toBe("allow");
  });
});

// Cubre: CA-CUR-15, CA-CUR-16
describe("cursos gestionados", () => {
  const courses = ["a1", "a2", "a3"].map((id, index) => ({
    id,
    itineraryId: "a",
    position: index + 1,
  }));

  it("el administrador activo gestiona todos", () => {
    expect(managedCourseIds(member([], { isAdmin: true }), courses)).toEqual(["a1", "a2", "a3"]);
  });

  it("el tutor, los suyos salvo aquel en el que hoy es residente", () => {
    expect(managedCourseIds(member([at(1, T), at(2, T), at(2, R)]), courses)).toEqual(["a1"]);
    expect(decide(member([at(1, T)]), "course.manage", { courseIds: ["a2"] })).toBe("not_found");
  });

  it("ni el residente, ni un suspendido, ni alguien sin membresía gestionan cursos", () => {
    expect(managedCourseIds(member([at(1, R)]), courses)).toEqual([]);
    expect(
      managedCourseIds(member([], { isAdmin: true, status: "suspended" }), courses),
    ).toEqual([]);
    expect(managedCourseIds(platformAdmin, courses)).toEqual([]);
    expect(decide(member([at(1, R)]), "course.manage", { courseIds: ["a1"] })).toBe("forbidden");
  });
});

// Cubre: CA-CUR-07
describe("contenido por itinerario", () => {
  const writes = ["module.write", "module.publish", "question.write", "case.write"] as const;

  it("el tutor edita el de sus itinerarios y no el de otros", () => {
    const tutor = member([at(1, T)]);
    for (const action of writes) {
      expect(decide(tutor, action, { itineraryId: "a" })).toBe("allow");
      expect(decide(tutor, action, { itineraryId: "b" })).toBe("not_found");
      expect(decide(tutor, action, {})).toBe("not_found");
    }
  });

  it("ser residente de un itinerario no da derecho a editarlo", () => {
    const mixed = member([at(1, T), at(1, R, "b")]);
    for (const action of writes) {
      expect(decide(mixed, action, { itineraryId: "b" })).toBe("not_found");
    }
    expect(decide(mixed, "module.read", { itineraryId: "b" })).toBe("allow");
    expect(decide(mixed, "ranking.read", { itineraryId: "c" })).toBe("not_found");
  });
});

// Cubre: CA-HOS-13, CA-REG-11, CA-REG-16
describe("consulta de plataforma", () => {
  const view = { hospitalId: "h1" };
  const viewer: Actor = { ...platformAdmin, platformView: view };
  // Escrita a mano: abrir una acción por error tiene que hacer fallar la prueba.
  const reads: Action[] = [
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
  ];
  const courses = ["a1", "a2"].map((id, index) => ({ id, itineraryId: "a", position: index + 1 }));

  it("la lista es cerrada", () => {
    expect([...PLATFORM_READS]).toEqual(reads);
  });

  it.each(actions)("%s sin membresía", (action) => {
    const allowed = reads.includes(action) || MATRIX[action] === "platform";
    expect(decide(viewer, action)).toBe(allowed ? "allow" : "forbidden");
    expect(decide(viewer, action, { hospitalId: "h1", ownerMembershipId: "other" })).toBe(
      allowed ? "allow" : "forbidden",
    );
  });

  it("un recurso de otro hospital no existe", () => {
    for (const action of reads) {
      expect(decide(viewer, action, { hospitalId: "h2" })).toBe("not_found");
    }
  });

  it("sin hospital elegido o sin el rol no lee nada", () => {
    for (const action of reads) {
      expect(decide(platformAdmin, action)).toBe("forbidden");
      expect(decide({ ...viewer, platformRoles: [] }, action)).toBe("forbidden");
    }
    expect(readScope(platformAdmin)).toBeNull();
    expect(readScope({ ...viewer, platformRoles: [] })).toBeNull();
  });

  it("con un rol menor o suspendido, lee como administrador y escribe como miembro", () => {
    for (const status of ["active", "suspended"] as const) {
      const tutor: Actor = {
        ...member([at(1, T)], { status }),
        platformRoles: ["platform_admin"],
        platformView: view,
      };
      expect(decide(tutor, "course.read", { courseIds: ["a2"] })).toBe("allow");
      expect(decide(tutor, "course.manage", { courseIds: ["a2"] })).toBe(
        status === "active" ? "not_found" : "not_active",
      );
      expect(readScope(tutor)).toEqual({ hospitalId: "h1", membershipId: "me", asAdmin: true });
    }
  });

  it("alcance de lectura y cursos gestionados", () => {
    expect(readScope(viewer)).toEqual({ hospitalId: "h1", membershipId: null, asAdmin: true });
    expect(readScope(member([at(1, T)]))).toEqual({
      hospitalId: "h1",
      membershipId: "me",
      asAdmin: false,
    });
    expect(readScope(actor("admin"))).toMatchObject({ asAdmin: true });
    expect(readScope(actor("admin", "suspended"))).toBeNull();
    expect(managedCourseIds(viewer, courses)).toEqual(["a1", "a2"]);
    expect(canInvite(viewer, { admin: true, courses: [] })).toBe(false);
  });
});

// Cubre: CA-DSH-05, CA-DSH-07, CA-DSH-08
describe("paneles", () => {
  it("el residente no alcanza ninguno", () => {
    for (const action of ["dashboard.admin", "dashboard.tutor", "dashboard.platform"] as const) {
      expect(decide(actor("resident"), action)).toBe("forbidden");
    }
  });

  it("la consulta de plataforma lee el del administrador, no el del tutor", () => {
    const viewer: Actor = { ...platformAdmin, platformView: { hospitalId: "h1" } };
    expect(decide(viewer, "dashboard.admin")).toBe("allow");
    expect(decide(viewer, "dashboard.tutor")).toBe("forbidden");
    expect(decide(viewer, "dashboard.platform")).toBe("allow");
    expect(decide(platformAdmin, "dashboard.admin")).toBe("forbidden");
  });
});

// Cubre: CA-CUR-08
describe("quién invita", () => {
  const grant = (courses: Enrollment[], admin = false) => ({ admin, courses });

  it("el tutor solo concede residente en sus cursos", () => {
    const tutor = member([at(1, T), at(2, T)]);
    expect(canInvite(tutor, grant([at(1, R)]))).toBe(true);
    expect(canInvite(tutor, grant([at(3, R)]))).toBe(false);
    expect(canInvite(tutor, grant([at(1, T)]))).toBe(false);
    expect(canInvite(tutor, grant([at(1, R)], true))).toBe(false);
    expect(canInvite(tutor, grant([at(1, R), at(3, R, "b")]))).toBe(false);
    expect(canInvite(tutor, grant([]))).toBe(false);
  });

  it("el administrador concede cualquier combinación válida", () => {
    const admin = member([], { isAdmin: true });
    expect(canInvite(admin, grant([], true))).toBe(true);
    expect(canInvite(admin, grant([at(3, T)], true))).toBe(true);
    expect(canInvite(admin, grant([at(3, R), at(1, T)]))).toBe(true);
    expect(canInvite(admin, grant([at(3, R)], true))).toBe(false);
    expect(canInvite(admin, grant([]))).toBe(false);
  });

  it("ni el residente, ni un suspendido, ni alguien sin membresía invitan", () => {
    expect(canInvite(member([at(1, R)]), grant([at(1, R)]))).toBe(false);
    expect(canInvite(member([], { isAdmin: true, status: "suspended" }), grant([], true))).toBe(
      false,
    );
    expect(canInvite(platformAdmin, grant([], true))).toBe(false);
  });
});
