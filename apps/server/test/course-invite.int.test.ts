import { auditEvent } from "@aeris/db";
import type { InviteResult, MeResponse } from "@aeris/shared";
import { describe, expect, it } from "vitest";
import { mailCount, uniqueEmail, withAuth } from "./support/auth.js";
import {
  accountOf,
  grantedOf,
  invitationsOf,
  invite,
  staffed,
} from "./support/courses.js";
import { captureLogs } from "./support/smtp.js";

const MAILPIT = "http://aeris-mailpit:8025";

const result = (response: { body: unknown }) => response.body as InviteResult;

async function mailText(email: string): Promise<{ Subject: string; Text: string }> {
  const search = await fetch(`${MAILPIT}/api/v1/search?query=to:${email}`);
  const { messages } = (await search.json()) as { messages: { ID: string }[] };
  const message = await fetch(`${MAILPIT}/api/v1/message/${messages[0]?.ID}`);
  return (await message.json()) as { Subject: string; Text: string };
}

describe("invitar desde un curso", () => {
  // Cubre: CA-CUR-14
  it("crea el usuario, deja la invitación pendiente y envía el aviso", async () => {
    await withAuth(async (h) => {
      const s = await staffed(h);
      const email = uniqueEmail("alta");

      const response = await invite(h, s.admin, s.courses.R2, {
        email: email.toUpperCase(),
        alias: "Alta nueva",
      });

      expect(response.status).toBe(201);
      expect(result(response)).toMatchObject({ extended: false, emailSent: true });
      expect((await accountOf(h, email))?.emailVerifiedAt).toBeNull();
      expect(await invitationsOf(h, email)).toMatchObject([
        { alias: "Alta nueva", usedAt: null, revokedAt: null },
      ]);
      const mail = await mailText(email);
      expect(mail.Subject).toBe("Te han invitado a AERIS");
      expect(mail.Text).toContain("http://aeris-web:3000/acceso");
      expect(mail.Text).not.toContain("token");
      expect(mail.Text).not.toContain("Alta nueva");
      const audit = await h.db.select().from(auditEvent);
      expect(audit).toMatchObject([
        { action: "invitation.create", target: result(response).invitationId },
      ]);

      // Un tutor, también como tutor de un curso, solo lo concede el administrador.
      const other = uniqueEmail("tutora");
      const asTutor = await invite(h, s.admin, s.courses.R3, {
        email: other,
        alias: "Nueva tutora",
        role: "tutor",
      });
      expect(asTutor.status).toBe(201);
      expect(await grantedOf(h, s.hospital, result(asTutor).invitationId)).toEqual(["R3 tutor"]);
    });
  });

  // Cubre: CA-CUR-15
  it("el tutor solo invita residentes a sus cursos", async () => {
    await withAuth(async (h) => {
      const s = await staffed(h);
      const other = await h.hospital("otro");
      const foreign = (await h.courseNamed(other.id, "R1")).courseId;
      const data = { email: uniqueEmail("ajeno"), alias: "Ajeno" };

      expect((await invite(h, s.tutor, s.courses.R1, data)).status).toBe(201);
      const cases = [
        [await invite(h, s.tutor, s.courses.R3, data), 404],
        [await invite(h, s.tutor, foreign, data), 404],
        [await invite(h, s.admin, foreign, data), 404],
        [await invite(h, s.tutor, s.courses.R1, { ...data, role: "tutor" }), 403],
      ] as const;
      for (const [response, status] of cases) expect(response.status).toBe(status);
    });
  });

  // Cubre: CA-CUR-17
  it("alias repetido: ni el de un miembro ni el de otra invitación pendiente", async () => {
    await withAuth(async (h) => {
      const s = await staffed(h);
      await h.addMember(s.hospital.id, uniqueEmail("miembro"), { alias: "Ocupado" });
      const first = { email: uniqueEmail("uno"), alias: "Reservado" };
      expect((await invite(h, s.admin, s.courses.R1, first)).status).toBe(201);

      for (const alias of ["ocupado", "RESERVADO"]) {
        const email = uniqueEmail("dos");
        const response = await invite(h, s.admin, s.courses.R1, { email, alias });
        expect(response.status).toBe(409);
        expect(response.body?.error).toBe("AliasTaken");
        expect(await accountOf(h, email)).toBeUndefined();
      }
    });
  });

  // Cubre: CA-CUR-17
  it("a la vez: con el mismo alias o el mismo correo solo entra una", async () => {
    await withAuth(async (h) => {
      const s = await staffed(h);

      const sameAlias = await Promise.all(
        ["uno", "dos"].map((name) =>
          invite(h, s.admin, s.courses.R1, { email: uniqueEmail(name), alias: "Gemelo" }),
        ),
      );
      expect(sameAlias.map((r) => r.status).sort()).toEqual([201, 409]);
      expect(sameAlias.find((r) => r.status === 409)?.body?.error).toBe("AliasTaken");

      const email = uniqueEmail("mismo");
      const sameEmail = await Promise.all(
        ["Primero", "Segundo"].map((alias) =>
          invite(h, s.admin, s.courses.R1, { email, alias }),
        ),
      );
      expect(sameEmail.map((r) => r.status).sort()).toEqual([201, 409]);
      expect(await invitationsOf(h, email)).toHaveLength(1);
    });
  });

  // Cubre: CA-CUR-19
  it("segundo curso: se añade a la invitación pendiente", async () => {
    await withAuth(async (h) => {
      const s = await staffed(h);
      const email = uniqueEmail("doble");
      const data = { email, alias: "Doble" };
      const first = await invite(h, s.tutor, s.courses.R1, data);

      const second = await invite(h, s.admin, s.courses.R3, { ...data, role: "tutor" });

      expect(second.status).toBe(201);
      expect(result(second)).toMatchObject({
        invitationId: result(first).invitationId,
        extended: true,
      });
      const granted = ["R1 resident", "R3 tutor"];
      expect(await grantedOf(h, s.hospital, result(first).invitationId)).toEqual(granted);

      const conflicts = [
        await invite(h, s.admin, s.courses.R2, data),
        await invite(h, s.admin, s.courses.R1, { ...data, role: "tutor" }),
      ];
      for (const response of conflicts) {
        expect(response.status).toBe(409);
        expect(response.body?.error).toBe("EnrollmentConflict");
      }

      const cookie = await h.signIn(email);
      const me = (await h.call("/api/me", { cookie })).body as unknown as MeResponse;
      expect(me.invitations).toMatchObject([
        {
          alias: "Doble",
          courses: [
            { courseName: "R1", role: "resident" },
            { courseName: "R3", role: "tutor" },
          ],
        },
      ]);
    });
  });

  // Cubre: CA-CUR-19
  it("segundo curso: otro tutor no puede añadirlo y la fecha tiene que encajar", async () => {
    await withAuth(async (h) => {
      const s = await staffed(h);
      const email = uniqueEmail("ajena");
      await invite(h, s.admin, s.courses.R3, { email, alias: "Ajena", role: "tutor" });

      const byTutor = await invite(h, s.tutor, s.courses.R1, { email, alias: "Ajena" });
      expect(byTutor.status).toBe(409);
      expect(byTutor.body?.error).toBe("InvitationExists");

      const mismatch = await invite(h, s.admin, s.courses.R2, {
        email,
        alias: "Ajena",
        joinDate: "2024-06-15",
      });
      expect(mismatch.status).toBe(422);
      expect(mismatch.body?.error).toBe("CourseMismatch");
    });
  });

  // Cubre: CA-CUR-19, CA-CUR-24
  it("ampliar tras el tope: un residente de R5 de hace años admite otro curso", async () => {
    await withAuth(async (h) => {
      const s = await staffed(h);
      const email = uniqueEmail("tope");
      const invitationId = await h.invite(
        s.hospital.id,
        email,
        { resident: "R5" },
        { alias: "Tope", joinDate: "2019-06-15" },
      );

      const response = await invite(h, s.admin, s.courses.R4, {
        email,
        alias: "Tope",
        role: "tutor",
      });

      expect(response.status).toBe(201);
      expect(await grantedOf(h, s.hospital, invitationId)).toEqual(["R4 tutor", "R5 resident"]);
      expect(await invitationsOf(h, email)).toMatchObject([{ joinDate: "2019-06-15" }]);
    });
  });

  // Cubre: CA-CUR-25
  it("aviso fallido: la invitación queda creada y quien invita lo sabe", async () => {
    await withAuth(
      async (h) => {
        // Sin enlace de acceso: `signIn` usa el correo real.
        const s = await staffed(h);
        const email = uniqueEmail("sinaviso");

        const response = await invite(h, s.admin, s.courses.R1, { email, alias: "Sin aviso" });

        expect(response.status).toBe(201);
        expect(result(response).emailSent).toBe(false);
        expect(await invitationsOf(h, email)).toHaveLength(1);
        expect(await mailCount(email)).toBe(0);
      },
      { failInvitationMail: true },
    );
  });

  it("límite: 60 por persona y hora, contando las rechazadas", async () => {
    await withAuth(async (h) => {
      const s = await staffed(h);
      const member = { email: s.adminEmail, alias: "Repetida" };
      for (let n = 0; n < 60; n += 1) {
        expect((await invite(h, s.admin, s.courses.R1, member)).status).toBe(409);
      }

      const data = { email: uniqueEmail("limite"), alias: "Limite" };
      const limited = await invite(h, s.admin, s.courses.R1, data);
      expect(limited.status).toBe(429);
      expect(limited.body?.error).toBe("RateLimited");
      // El cupo es de cada persona.
      expect((await invite(h, s.tutor, s.courses.R1, data)).status).toBe(201);
    });
  });

  it.each([false, true])("sin datos en el log (aviso fallido: %s)", async (fail) => {
    await withAuth(
      async (h) => {
        const s = await staffed(h);
        const email = uniqueEmail("privada");
        const logs = captureLogs();
        try {
          await invite(h, s.admin, s.courses.R1, { email, alias: "Alias secreto" });

          const lines = logs.lines();
          const event = fail ? "mail.invite_failed" : "mail.invite_accepted";
          expect(lines.filter((line) => line.fields.event === event)).toHaveLength(1);
          const text = JSON.stringify(lines).toLowerCase();
          for (const secret of [email, email.split("@")[0] ?? email, "alias secreto"]) {
            expect(text).not.toContain(secret.toLowerCase());
          }
        } finally {
          logs.restore();
        }
      },
      { failInvitationMail: fail },
    );
  });
});
