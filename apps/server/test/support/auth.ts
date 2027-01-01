// Entorno de los tests de acceso: esquema temporal, sesión y correo reales y
// reloj inyectado. Las invitaciones se insertan como dato.
import { randomBytes } from "node:crypto";
import { setTimeout as sleep } from "node:timers/promises";
import {
  createDb,
  createPool,
  enrollment,
  ensureAccount,
  findCourses,
  insertHospitalWithAdmins,
  invitation,
  invitationCourse,
  membership,
  runMigrations,
  updateAccountNames,
  uuidv7,
} from "@aeris/db";
import { madridToday, type MembershipStatus, type MeResponse } from "@aeris/shared";
import { z } from "@hono/zod-openapi";
import { expect } from "vitest";
import { withTempSchema } from "../../../../packages/db/src/testing/temp-schema.js";
import { type AppDeps, createApp } from "../../src/app.js";
import { describeSmtpUrl, smtpSecrets } from "../../src/auth/mail-log.js";
import { createMailer } from "../../src/auth/mailer.js";
import type { ExternalProvider } from "../../src/auth/oidc.js";
import { sessionResolver } from "../../src/auth/session.js";
import { createRouter, defineRoute } from "../../src/http/route.js";

const MAILPIT = "http://aeris-mailpit:8025";

type Database = ReturnType<typeof createDb>;

export const uniqueEmail = (name: string) =>
  `${name}-${randomBytes(4).toString("hex")}@fixture.example`;

/** Lo que concede una invitación o tiene un miembro, con los cursos por nombre. */
export interface GrantByName {
  admin?: boolean;
  resident?: "R1" | "R2" | "R3" | "R4" | "R5";
  tutor?: string[];
}

export interface Hospital {
  id: string;
  adminEmails: string[];
}

interface Call {
  method?: string;
  body?: unknown;
  cookie?: string;
  headers?: Record<string, string>;
}

/** Ruta de prueba con una acción de hospital. */
function hospitalRoute() {
  const router = createRouter();
  router.openapi(
    defineRoute({
      method: "get",
      path: "/module",
      auth: { action: "module.read" },
      "x-audience": "staff",
      responses: {
        200: {
          description: "ok",
          content: { "application/json": { schema: z.object({ hospitalId: z.string() }) } },
        },
      },
    }),
    (c) => c.json({ hospitalId: c.get("actor")?.membership?.hospitalId ?? "" }, 200),
  );
  return router;
}

async function mailIds(email: string): Promise<string[]> {
  const response = await fetch(`${MAILPIT}/api/v1/search?query=to:${email}`);
  const { messages } = (await response.json()) as { messages: { ID: string }[] };
  return messages.map((message) => message.ID);
}

export async function mailCount(email: string): Promise<number> {
  return (await mailIds(email)).length;
}

function createHarness(
  db: Database,
  smtpUrl: string,
  failInvitationMail: boolean,
  providers: ExternalProvider[],
  files: AppDeps["files"],
) {
  const clock = { now: new Date("2026-06-15T10:00:00Z") };
  const now = () => clock.now;
  const appUrl = "http://aeris-web:3000";
  const smtp = createMailer({ smtpUrl, from: "AERIS <no-responder@aeris.example>" });
  const mailer = failInvitationMail
    ? {
        ...smtp,
        sendInvitation: async (to: string) => {
          throw new Error(`Rechazado: ${to}`);
        },
      }
    : smtp;
  const app = createApp({
    db,
    checkDb: async () => true,
    checkStorage: async () => true,
    resolveActor: sessionResolver({ db, now }),
    mailer,
    smtpSecrets: smtpSecrets(smtpUrl),
    smtpUnreliable: !describeSmtpUrl(smtpUrl).parsed,
    appUrl,
    providers,
    now,
    files,
  });
  app.route("/api/test", hospitalRoute());

  const seen = new Set<string>();

  async function call(path: string, options: Call = {}) {
    const hasBody = options.body !== undefined;
    const response = await app.request(path, {
      method: options.method ?? "GET",
      headers: {
        ...(hasBody ? { "content-type": "application/json" } : {}),
        ...(options.cookie ? { cookie: options.cookie } : {}),
        ...options.headers,
      },
      ...(hasBody ? { body: JSON.stringify(options.body) } : {}),
    });
    const text = await response.text();
    const body = (text.startsWith("{") ? JSON.parse(text) : null) as { error?: string } | null;
    const setCookie = response.headers.get("set-cookie") ?? "";
    return {
      status: response.status,
      body,
      cookie: setCookie.split(";")[0] ?? "",
      setCookie,
      setCookies: response.headers.getSetCookie(),
      location: response.headers.get("location") ?? "",
    };
  }

  /** Envío `multipart`; la cabecera con el separador la pone la petición. */
  async function upload(path: string, cookie: string, body: FormData) {
    const response = await app.request(path, { method: "POST", headers: { cookie }, body });
    const text = await response.text();
    return {
      status: response.status,
      body: (text.startsWith("{") ? JSON.parse(text) : null) as { error?: string } | null,
    };
  }

  /** Respuesta sin interpretar: ficheros. */
  async function download(path: string, cookie: string) {
    const response = await app.request(path, { headers: { cookie } });
    const data = Buffer.from(await response.arrayBuffer());
    return { status: response.status, headers: response.headers, data };
  }

  const requestLink = async (email: string, headers?: Record<string, string>) =>
    (await call("/api/auth/magic-link", { method: "POST", body: { email }, headers })).status;

  /**
   * Token del siguiente correo sin leer que lleve enlace (el aviso de invitación
   * no lo lleva); el envío no se espera en la respuesta.
   */
  async function waitForToken(email: string): Promise<string> {
    for (let i = 0; i < 100; i += 1) {
      const id = (await mailIds(email)).find((candidate) => !seen.has(candidate));
      if (id) {
        seen.add(id);
        const response = await fetch(`${MAILPIT}/api/v1/message/${id}`);
        const { Text } = (await response.json()) as { Text: string };
        const token = /\/acceso\/entrar#token=([\w-]+)/.exec(Text)?.[1];
        if (token) return token;
        continue;
      }
      await sleep(100);
    }
    throw new Error("No ha llegado el correo");
  }

  const redeem = (token: string, cookie?: string) =>
    call("/api/auth/redeem", { method: "POST", body: { token }, cookie });

  async function signIn(email: string): Promise<string> {
    expect(await requestLink(email)).toBe(202);
    const response = await redeem(await waitForToken(email));
    expect(response.status).toBe(204);
    return response.cookie;
  }

  async function me(cookie: string) {
    const response = await call("/api/me", { cookie });
    expect(response.status).toBe(200);
    return response.body as unknown as MeResponse;
  }

  async function hospital(slug: string): Promise<Hospital> {
    const adminEmails = [uniqueEmail("admin1"), uniqueEmail("admin2")];
    const { hospitalId } = await db.transaction((tx) =>
      insertHospitalWithAdmins(tx, { name: `Hospital ${slug}`, slug, adminEmails }),
    );
    return { id: hospitalId, adminEmails };
  }

  /** Curso del itinerario por defecto por su nombre. */
  async function courseNamed(hospitalId: string, name: string) {
    const found = (await findCourses(db, hospitalId)).find((c) => c.name === name);
    if (!found) throw new Error(`No existe el curso ${name}`);
    return { itineraryId: found.itineraryId, courseId: found.id };
  }

  async function grantedCourses(hospitalId: string, grant: GrantByName) {
    const names = [
      ...(grant.resident ? [{ name: grant.resident, role: "resident" as const }] : []),
      ...(grant.tutor ?? []).map((name) => ({ name, role: "tutor" as const })),
    ];
    const courses = [];
    for (const { name, role } of names) {
      courses.push({ ...(await courseNamed(hospitalId, name)), role });
    }
    return courses;
  }

  async function invite(
    hospitalId: string,
    email: string,
    grant: GrantByName = { resident: "R1" },
    options: { alias?: string; joinDate?: string; createdBy?: string; grantedOn?: string } = {},
  ): Promise<string> {
    const id = uuidv7();
    const { grantedOn = madridToday(clock.now), ...values } = options;
    const courses = await grantedCourses(hospitalId, grant);
    await db.transaction((tx) => ensureAccount(tx, email));
    await db
      .insert(invitation)
      .values({ ...values, id, hospitalId, email, isAdmin: grant.admin ?? false });
    if (courses.length > 0) {
      await db
        .insert(invitationCourse)
        .values(courses.map((c) => ({ ...c, grantedOn, hospitalId, invitationId: id })));
    }
    return id;
  }

  /** Sin concesión indicada, residente de R1. */
  async function addMember(
    hospitalId: string,
    email: string,
    options: GrantByName & {
      status?: MembershipStatus;
      /** `false`: la cuenta queda sin nombre ni apellidos. */
      names?: boolean;
      alias?: string;
      joinDate?: string;
    } = {},
  ): Promise<{ accountId: string; membershipId: string }> {
    const {
      status = "active",
      names = true,
      // Lo aleatorio va delante: el recorte a 30 no puede dejar dos alias iguales.
      alias = `${randomBytes(4).toString("hex")}-${email}`.slice(0, 30),
      joinDate,
      ...wanted
    } = options;
    const grant = Object.keys(wanted).length > 0 ? wanted : { resident: "R1" as const };
    const accountId = await db.transaction((tx) => ensureAccount(tx, email));
    if (names) {
      await db.transaction((tx) =>
        updateAccountNames(tx, accountId, { firstName: "Nombre", lastName: "Ficticio" }),
      );
    }
    const membershipId = uuidv7();
    await db.insert(membership).values({
      id: membershipId,
      hospitalId,
      accountId,
      alias,
      isAdmin: grant.admin ?? false,
      status,
    });
    const courses = await grantedCourses(hospitalId, grant);
    if (courses.length > 0) {
      await db
        .insert(enrollment)
        .values(
          courses.map((c) => ({
            ...c,
            id: uuidv7(),
            hospitalId,
            membershipId,
            joinDate: c.role === "resident" ? (joinDate ?? null) : null,
          })),
        );
    }
    return { accountId, membershipId };
  }

  return {
    db,
    clock,
    call,
    upload,
    download,
    requestLink,
    waitForToken,
    redeem,
    signIn,
    me,
    hospital,
    courseNamed,
    invite,
    addMember,
  };
}

export type Harness = ReturnType<typeof createHarness>;

export async function withAuth(
  fn: (harness: Harness) => Promise<void>,
  options: {
    smtpUrl?: string;
    failInvitationMail?: boolean;
    providers?: ExternalProvider[];
    files?: AppDeps["files"];
  } = {},
): Promise<void> {
  const smtpUrl = options.smtpUrl ?? process.env.SMTP_URL ?? "";
  const databaseUrl = process.env.DATABASE_URL ?? "";
  await withTempSchema(async (schema) => {
    await runMigrations(databaseUrl, schema);
    const pool = createPool(databaseUrl, schema);
    try {
      await fn(
        createHarness(
          createDb(pool),
          smtpUrl,
          options.failInvitationMail ?? false,
          options.providers ?? [],
          options.files,
        ),
      );
    } finally {
      await pool.end();
    }
  });
}
