import {
  coursesResponseSchema,
  DomainError,
  enrollMemberSchema,
  enrollResultSchema,
  invitationsResponseSchema,
  inviteResultSchema,
  inviteSchema,
  studentsResponseSchema,
} from "@aeris/shared";
import { type OpenAPIHono, z } from "@hono/zod-openapi";
import type { Context } from "hono";
import type { AppDeps } from "../app.js";
import type { AuthDeps } from "../auth/auth.service.js";
import { createRouter, defineRoute } from "../http/route.js";
import {
  enrollMember,
  listCourseInvitations,
  listCourses,
  listStudents,
} from "./courses.service.js";
import { invite, withdraw } from "./invitations.service.js";

/** El tutor solo alcanza sus cursos; el hospital lo comprueba el servicio. */
const manage = {
  auth: {
    action: "course.manage",
    resource: async (c: Context) => ({ courseIds: [c.req.param("courseId") ?? ""] }),
  },
  "x-audience": "staff",
} as const;

/** Lectura de un curso: la alcanza también la consulta de plataforma. */
const read = { ...manage, auth: { ...manage.auth, action: "course.read" } } as const;

const course = z.object({ courseId: z.uuid() });

const json = <T>(schema: T) => ({ content: { "application/json": { schema } } });

function actorOf(c: Context) {
  const actor = c.get("actor");
  if (!actor) throw new DomainError("Unauthenticated");
  return actor;
}

export function courseRoutes(app: AppDeps): OpenAPIHono {
  const router = createRouter();
  const deps: AuthDeps = {
    db: app.db,
    mailer: app.mailer,
    appUrl: app.appUrl,
    smtpSecrets: app.smtpSecrets,
    smtpUnreliable: app.smtpUnreliable,
    now: app.now ?? (() => new Date()),
  };

  router.openapi(
    defineRoute({
      method: "get",
      path: "/courses",
      auth: { action: "course.list" },
      "x-audience": "staff",
      responses: {
        200: { description: "Cursos que gestiona", ...json(coursesResponseSchema) },
      },
    }),
    async (c) => c.json(await listCourses(deps, actorOf(c)), 200),
  );

  router.openapi(
    defineRoute({
      ...read,
      method: "get",
      path: "/courses/{courseId}/students",
      request: { params: course },
      responses: {
        200: { description: "Alumnos del curso", ...json(studentsResponseSchema) },
      },
    }),
    async (c) =>
      c.json(await listStudents(deps, actorOf(c), c.req.valid("param").courseId), 200),
  );

  router.openapi(
    defineRoute({
      ...read,
      method: "get",
      path: "/courses/{courseId}/invitations",
      request: { params: course },
      responses: {
        200: { description: "Invitaciones del curso", ...json(invitationsResponseSchema) },
      },
    }),
    async (c) =>
      c.json(await listCourseInvitations(deps, actorOf(c), c.req.valid("param").courseId), 200),
  );

  router.openapi(
    defineRoute({
      ...manage,
      method: "post",
      path: "/courses/{courseId}/invitations",
      request: { params: course, body: json(inviteSchema) },
      responses: {
        201: { description: "Invitación creada o ampliada", ...json(inviteResultSchema) },
      },
    }),
    async (c) =>
      c.json(
        await invite(deps, actorOf(c), c.req.valid("param").courseId, c.req.valid("json")),
        201,
      ),
  );

  router.openapi(
    defineRoute({
      ...manage,
      method: "delete",
      path: "/courses/{courseId}/invitations/{invitationId}",
      request: { params: course.extend({ invitationId: z.uuid() }) },
      responses: { 204: { description: "Retirada del curso" } },
    }),
    async (c) => {
      const { courseId, invitationId } = c.req.valid("param");
      await withdraw(deps, actorOf(c), courseId, invitationId);
      return c.body(null, 204);
    },
  );

  router.openapi(
    defineRoute({
      method: "post",
      path: "/courses/{courseId}/enrollments",
      auth: { action: "enrollment.create" },
      "x-audience": "staff",
      request: { params: course, body: json(enrollMemberSchema) },
      responses: { 201: { description: "Inscrito", ...json(enrollResultSchema) } },
    }),
    async (c) =>
      c.json(
        await enrollMember(deps, actorOf(c), c.req.valid("param").courseId, c.req.valid("json")),
        201,
      ),
  );

  return router;
}
