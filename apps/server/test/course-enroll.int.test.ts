import { auditEvent } from "@aeris/db";
import { describe, expect, it } from "vitest";
import { uniqueEmail, withAuth } from "./support/auth.js";
import {
  accountOf,
  enroll,
  enrollmentsOf,
  invitationsOf,
  invite,
  staffed,
} from "./support/courses.js";

// Cubre: CA-CUR-20
describe("inscripción directa de un miembro", () => {
  it("inscribe sin invitación, con la fecha si es residente", async () => {
    await withAuth(async (h) => {
      const s = await staffed(h);
      const email = uniqueEmail("miembro");
      const member = await h.addMember(s.hospital.id, email, { tutor: ["R1"] });

      const response = await enroll(h, s.admin, s.courses.R3, {
        email: email.toUpperCase(),
        role: "resident",
        joinDate: "2025-06-15",
      });

      expect(response.status).toBe(201);
      const rows = await enrollmentsOf(h, s.hospital.id, member.membershipId);
      expect(rows.filter((row) => row.role === "resident")).toMatchObject([
        // Se guarda el curso de la fecha de incorporación.
        { courseId: s.courses.R2, joinDate: "2025-06-15" },
      ]);
      expect(await invitationsOf(h, email)).toEqual([]);
      expect(await h.db.select().from(auditEvent)).toMatchObject([
        { action: "enrollment.create" },
      ]);
    });
  });

  it("no válida: combinación incompatible, fecha que no encaja o quien no es miembro", async () => {
    await withAuth(async (h) => {
      const s = await staffed(h);
      const email = uniqueEmail("residente");
      await h.addMember(s.hospital.id, email, { resident: "R2" });

      const cases = [
        [{ email, role: "resident" }, s.courses.R3, 409, "EnrollmentConflict"],
        [{ email, role: "tutor" }, s.courses.R2, 409, "EnrollmentConflict"],
        [
          { email: s.adminEmail, role: "resident" },
          s.courses.R1,
          409,
          "EnrollmentConflict",
        ],
        [
          { email: s.tutorEmail, role: "resident", joinDate: "2020-06-15" },
          s.courses.R3,
          422,
          "CourseMismatch",
        ],
        [{ email: uniqueEmail("nadie"), role: "tutor" }, s.courses.R1, 404, "NotFound"],
      ] as const;
      for (const [body, courseId, status, error] of cases) {
        const response = await enroll(h, s.admin, courseId, body);
        expect([response.status, response.body?.error]).toEqual([status, error]);
      }
    });
  });

  it("suspendido: ni se inscribe ni se invita", async () => {
    await withAuth(async (h) => {
      const s = await staffed(h);
      const email = uniqueEmail("suspendido");
      await h.addMember(s.hospital.id, email, { status: "suspended" });

      const responses = [
        await enroll(h, s.admin, s.courses.R2, { email, role: "tutor" }),
        await invite(h, s.admin, s.courses.R2, { email, alias: "Otro", role: "tutor" }),
      ];

      for (const response of responses) {
        expect([response.status, response.body?.error]).toEqual([409, "MemberSuspended"]);
      }
    });
  });

  it("tutor: no inscribe y al invitar a un miembro no sabe si está suspendido", async () => {
    await withAuth(async (h) => {
      const s = await staffed(h);
      const active = uniqueEmail("activo");
      const suspended = uniqueEmail("suspendido");
      await h.addMember(s.hospital.id, active);
      await h.addMember(s.hospital.id, suspended, { status: "suspended" });

      const direct = await enroll(h, s.tutor, s.courses.R1, { email: active, role: "resident" });
      expect(direct.status).toBe(403);
      for (const email of [active, suspended]) {
        const response = await invite(h, s.tutor, s.courses.R1, { email, alias: "Nuevo" });
        expect([response.status, response.body?.error]).toEqual([409, "MemberNeedsAdmin"]);
      }
      const byAdmin = await invite(h, s.admin, s.courses.R1, { email: active, alias: "Nuevo" });
      expect(byAdmin.body?.error).toBe("MemberExists");
      // Nada se ha modificado.
      expect(await invitationsOf(h, active)).toEqual([]);
      expect((await accountOf(h, active))?.firstName).toBe("Nombre");
    });
  });
});
