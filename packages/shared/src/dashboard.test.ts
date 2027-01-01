import { describe, expect, it } from "vitest";
import {
  type ActivityInvitation,
  type ActivityMember,
  summarizeHospital,
  summarizeTutor,
  sumFigures,
  toFigures,
} from "./dashboard.js";
import { adminDashboardSchema, hospitalFiguresSchema } from "./dashboard.schema.js";
import { addDays } from "./dates.js";
import type { EnrollmentRole } from "./enrollment.js";

const TODAY = "2026-06-15";
const daysAgo = (days: number) => addDays(TODAY, -days);
const uuid = (n: number) => `00000000-0000-7000-8000-${String(n).padStart(12, "0")}`;

const COURSES = [1, 2, 3].map((n) => ({
  id: uuid(n),
  name: `R${n}`,
  itineraryName: "Itinerario ficticio",
}));
const [R1, R2, R3] = COURSES.map((course) => course.id) as [string, string, string];

const as = (courseId: string, role: EnrollmentRole) => ({ itineraryId: "i", courseId, role });

let next = 0;
const member = (over: Partial<ActivityMember> = {}): ActivityMember => ({
  id: `m${(next += 1)}`,
  status: "active",
  isAdmin: false,
  createdOn: daysAgo(365),
  lastAccessOn: null,
  enrollments: [],
  ...over,
});

const invitation = (over: Partial<ActivityInvitation> = {}): ActivityInvitation => ({
  createdBy: null,
  createdOn: TODAY,
  usedOn: null,
  revoked: false,
  ...over,
});

const summary = (members: ActivityMember[], invitations: ActivityInvitation[] = []) =>
  summarizeHospital({ courses: COURSES, members, invitations, today: TODAY });

// Cubre: CA-DSH-02
describe("usuarios activos", () => {
  it("cuenta hoy−6 y hoy−29, y no hoy−7 ni hoy−30", () => {
    const at = (days: number) => member({ lastAccessOn: daysAgo(days), isAdmin: true });
    const { activeUsers } = summary([at(0), at(6), at(7), at(29), at(30), member()]);
    expect(activeUsers.last7Days).toEqual({ total: 2, admin: 2, tutor: 0, resident: 0 });
    expect(activeUsers.last30Days).toEqual({ total: 4, admin: 4, tutor: 0, resident: 0 });
  });

  it("quien tiene dos roles cuenta en ambos y una vez en el total", () => {
    const { activeUsers } = summary([
      member({ lastAccessOn: TODAY, isAdmin: true, enrollments: [as(R1, "tutor")] }),
      member({ lastAccessOn: TODAY, enrollments: [as(R1, "resident"), as(R2, "tutor")] }),
      // Sin roles: solo en el total.
      member({ lastAccessOn: TODAY }),
    ]);
    expect(activeUsers.last7Days).toEqual({ total: 3, admin: 1, tutor: 2, resident: 1 });
  });

  it("no cuenta a los suspendidos, que salen aparte", () => {
    const result = summary([member({ status: "suspended", lastAccessOn: TODAY })]);
    expect(result.activeUsers.last30Days.total).toBe(0);
    expect(result.suspended).toBe(1);
  });
});

// Cubre: CA-DSH-02
describe("altas e invitaciones", () => {
  it("las altas cuentan cualquier estado, desde hoy−29", () => {
    const result = summary([
      member({ createdOn: TODAY }),
      member({ createdOn: daysAgo(29), status: "suspended" }),
      member({ createdOn: daysAgo(30) }),
    ]);
    expect(result.newMembers30Days).toBe(2);
  });

  it("sin usar más de 7 días: la de 8 sí y la de 7 no", () => {
    const { invitations } = summary(
      [],
      [
        invitation({ createdOn: daysAgo(7) }),
        invitation({ createdOn: daysAgo(8) }),
        invitation({ createdOn: daysAgo(40), revoked: true }),
      ],
    );
    expect(invitations).toEqual({ pending: 2, pendingOver7Days: 1, accepted30Days: 0 });
  });

  it("aceptadas: las de hoy−29 cuentan y las de hoy−30 no", () => {
    const { invitations } = summary(
      [],
      [
        invitation({ createdOn: daysAgo(40), usedOn: daysAgo(29) }),
        invitation({ createdOn: daysAgo(40), usedOn: daysAgo(30) }),
      ],
    );
    expect(invitations).toEqual({ pending: 0, pendingOver7Days: 0, accepted30Days: 1 });
  });
});

// Cubre: CA-DSH-03
describe("curso sin tutor", () => {
  it("sin tutor, con tutor suspendido y con tutor que hoy es su residente", () => {
    const result = summary([
      member({ status: "suspended", enrollments: [as(R1, "tutor")] }),
      member({ enrollments: [as(R2, "tutor"), as(R2, "resident")] }),
      member({ enrollments: [as(R3, "tutor")] }),
    ]);
    expect(result.courses.map((c) => [c.courseName, c.residents, c.tutors])).toEqual([
      ["R1", 0, 0],
      ["R2", 1, 0],
      ["R3", 0, 1],
    ]);
    expect(result.people).toEqual({ residents: 1, tutors: 1, coursesWithoutTutor: 2 });
  });
});

// Cubre: CA-DSH-04
describe("panel del tutor", () => {
  it("solo sus cursos, residentes distintos con acceso y sus invitaciones pendientes", () => {
    const result = summarizeTutor({
      courses: COURSES,
      today: TODAY,
      membershipId: "yo",
      courseIds: [R1, R2],
      members: [
        member({ lastAccessOn: TODAY, enrollments: [as(R1, "resident")] }),
        member({ lastAccessOn: daysAgo(7), enrollments: [as(R2, "resident")] }),
        member({ lastAccessOn: TODAY, enrollments: [as(R3, "resident")] }),
        member({ lastAccessOn: TODAY, status: "suspended", enrollments: [as(R1, "resident")] }),
        member({ lastAccessOn: TODAY, enrollments: [as(R1, "tutor")] }),
      ],
      invitations: [
        invitation({ createdBy: "yo" }),
        invitation({ createdBy: "yo", usedOn: TODAY }),
        invitation({ createdBy: "yo", revoked: true }),
        invitation({ createdBy: "otro" }),
      ],
    });
    expect(result.courses.map((c) => [c.courseName, c.residents])).toEqual([
      ["R1", 1],
      ["R2", 1],
    ]);
    expect(result.activeResidents7Days).toBe(1);
    expect(result.pendingInvitations).toBe(1);
  });
});

// Cubre: CA-DSH-07
describe("totales", () => {
  it("suman las filas, contrato estricto incluido", () => {
    const dashboard = summary(
      [member({ isAdmin: true, lastAccessOn: TODAY, createdOn: TODAY })],
      [invitation()],
    );
    // La cifra de logros la añade el servicio; no sale de la actividad.
    const panel = { ...dashboard, achievementsToReview: 0 };
    expect(adminDashboardSchema.parse(panel)).toEqual(panel);
    const figures = toFigures(dashboard);
    expect(hospitalFiguresSchema.parse(figures)).toEqual(figures);
    const totals = sumFigures([figures, figures]);
    expect(totals.activeUsers.last7Days).toEqual({ total: 2, admin: 2, tutor: 0, resident: 0 });
    expect(totals.newMembers30Days).toBe(2);
    expect(totals.invitations.pending).toBe(2);
    expect(totals.people.coursesWithoutTutor).toBe(6);
  });

  it("sin filas, todo a cero", () => {
    // Ningún valor distinto de cero (las claves sí llevan dígitos).
    expect(JSON.stringify(sumFigures([]))).not.toMatch(/:[1-9]/);
  });
});
