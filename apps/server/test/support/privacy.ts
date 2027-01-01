// Comprobador de privacidad: llama a todas las operaciones declaradas como quien
// no es el titular de los datos privados.
import { isDeepStrictEqual } from "node:util";
import { achievement, enrollment, invitation, question, studyModule } from "@aeris/db";
import { type Action, type PermissionRule, PERMISSIONS } from "@aeris/shared";
import type { OpenAPIHono } from "@hono/zod-openapi";
import { and, eq } from "drizzle-orm";
import { pdfFile, uploadForm } from "./files.js";
import type { Fixture } from "./fixtures.js";
import { listOperations, type Operation } from "./inventory.js";

export type Probe = {
  params?: Record<string, string>;
  query?: Record<string, string>;
  body?: unknown;
  /** Cuerpo `multipart`; la cabecera la pone la petición. */
  form?: () => FormData;
  /** Se ejecuta antes de cada llamada: las escrituras se repiten. */
  prepare?: () => Promise<void>;
};

const PROBE_EMAIL = "sonda@fixture.example";
const NAMES = { firstName: "Nombre", lastName: "Ficticio" };

const moduleBody = (f: Fixture) => ({
  name: "Módulo ficticio",
  cover: 1,
  description: "",
  syllabus: "",
  courseIds: [f.courseId],
  residentIds: [],
  startDate: null,
  dueDate: null,
  mandatory: false,
  simulationsAllowed: false,
  pilotNotice: false,
  activities: [],
  bibliography: [],
});

const questionBody = {
  topic: "Tema ficticio",
  stem: "Pregunta ficticia de la sonda",
  options: ["Opción 1", "Opción 2"],
  correct: "A",
  explanation: "Comentario ficticio.",
  reference: "",
  sourceUrl: null,
  imageFileId: null,
  imageUrl: null,
};

const caseBody = {
  title: "Caso ficticio de la sonda",
  body: "Historia inventada.",
  options: ["Decisión 1", "Decisión 2"],
  referenceOption: "A",
  explanation: "Comentario ficticio.",
  imageFileId: null,
  published: true,
};

const PROBE_UUID = "01900000-0000-7000-8000-000000000000";

const achievementBody = (proofFileId: string) => ({
  category: "other",
  title: "Logro ficticio de la sonda",
  doneOn: "2026-01-10",
  description: "",
  proofFileId,
});

const csvFile =
  "Tema,Pregunta,A,B,C,D,E,F,Correcta,Comentario,Referencia,Enlace,Imagen\n" +
  "Tema ficticio,Pregunta ficticia importada,Opción 1,Opción 2,,,,,A,Comentario ficticio.,,,\n";

/** La primera pregunta de la fixture, vigente aunque una sonda la haya retirado. */
const questionProbe = (f: Fixture): Probe => {
  const id = f.questions[0]?.id ?? "";
  return {
    params: { id },
    prepare: async () => {
      await f.db.update(question).set({ retiredAt: null }).where(eq(question.id, id));
    },
  };
};

/**
 * Las escrituras de práctica van después de las de módulos y banco, que dejan el
 * módulo en borrador, la pregunta retirada y otra versión actual: se republica y
 * se recupera antes de cada llamada. La versión no se restaura (`PUT` calcularía
 * otra vez la 2); `confirm` envía la vigente.
 */
const studyProbe = (f: Fixture, body?: { selected: string; versionId: string }): Probe => {
  const questionId = f.questions[0]?.id ?? "";
  return {
    params: { moduleId: f.moduleId, questionId },
    ...(body ? { body } : {}),
    prepare: async () => {
      await f.db.update(studyModule).set({ published: true }).where(eq(studyModule.id, f.moduleId));
      await f.db.update(question).set({ retiredAt: null }).where(eq(question.id, questionId));
      if (!body) return;
      const [row] = await f.db
        .select({ versionId: question.currentVersionId })
        .from(question)
        .where(eq(question.id, questionId));
      body.versionId = row?.versionId ?? "";
    },
  };
};

/** Sondas por operación (`"GET /api/x/{id}"`): cada módulo añade las suyas. */
export const PROBES: Record<string, (f: Fixture) => Probe> = {
  "POST /api/auth/magic-link": () => ({ body: { email: "nadie@fixture.example" } }),
  "POST /api/auth/redeem": () => ({ body: { token: "no-valido" } }),
  "POST /api/auth/logout": () => ({}),
  "POST /api/session/switch": (f) => ({ body: { hospitalId: f.hospitalId } }),
  "POST /api/memberships/accept": (f) => ({
    body: { hospitalId: f.hospitalId, alias: "sonda", ...NAMES },
  }),
  "GET /api/me": () => ({}),
  "GET /api/dashboard/admin": () => ({}),
  "GET /api/dashboard/tutor": () => ({}),
  "GET /api/dashboard/platform": () => ({}),
  "PATCH /api/me/profile": () => ({ body: NAMES }),
  "GET /api/courses": () => ({}),
  "GET /api/courses/{courseId}/students": (f) => ({ params: { courseId: f.courseId } }),
  "GET /api/courses/{courseId}/invitations": (f) => ({ params: { courseId: f.courseId } }),
  "POST /api/courses/{courseId}/invitations": (f) => ({
    params: { courseId: f.courseId },
    body: { email: PROBE_EMAIL, alias: "Sondeado", role: "resident" },
    prepare: async () => {
      await f.db
        .update(invitation)
        .set({ revokedAt: new Date() })
        .where(eq(invitation.email, PROBE_EMAIL));
    },
  }),
  "DELETE /api/courses/{courseId}/invitations/{invitationId}": (f) => ({
    params: { courseId: f.courseId, invitationId: f.invitationId },
    prepare: () => f.restoreInvitation(),
  }),
  "POST /api/courses/{courseId}/enrollments": (f) => ({
    params: { courseId: f.otherCourseId },
    body: { email: "segundo@fixture.example", role: "tutor" },
    prepare: async () => {
      await f.db
        .delete(enrollment)
        .where(
          and(
            eq(enrollment.membershipId, f.otherResidentMembershipId),
            eq(enrollment.courseId, f.otherCourseId),
          ),
        );
    },
  }),
  "GET /api/modules": () => ({}),
  "GET /api/modules/{id}": (f) => ({ params: { id: f.moduleId } }),
  "GET /api/module-options": () => ({}),
  "GET /api/library": () => ({}),
  "POST /api/modules": (f) => ({ body: { ...moduleBody(f), itineraryId: f.itineraryId } }),
  "PUT /api/modules/{id}": (f) => ({ params: { id: f.moduleId }, body: moduleBody(f) }),
  "POST /api/modules/{id}/publish": (f) => ({ params: { id: f.moduleId } }),
  "POST /api/modules/{id}/unpublish": (f) => ({ params: { id: f.moduleId } }),
  "GET /api/modules/{id}/questions": (f) => ({ params: { id: f.moduleId } }),
  "POST /api/modules/{id}/questions": (f) => ({
    params: { id: f.moduleId },
    body: questionBody,
  }),
  "GET /api/questions/csv-template": () => ({}),
  "GET /api/questions/{id}": questionProbe,
  "PUT /api/questions/{id}": (f) => ({ ...questionProbe(f), body: questionBody }),
  "DELETE /api/questions/{id}": questionProbe,
  "POST /api/modules/{id}/questions/import": (f) => ({
    params: { id: f.moduleId },
    form: () => uploadForm(Buffer.from(csvFile), {}, "preguntas.csv"),
  }),
  "GET /api/modules/{id}/questions/export": (f) => ({ params: { id: f.moduleId } }),
  "GET /api/study/{moduleId}": (f) => studyProbe(f),
  "GET /api/study/{moduleId}/questions/{questionId}": (f) => studyProbe(f),
  "POST /api/study/{moduleId}/questions/{questionId}/confirm": (f) =>
    studyProbe(f, { selected: "A", versionId: f.questions[0]?.versionId ?? "" }),
  "PUT /api/study/{moduleId}/cursor": (f) => ({
    ...studyProbe(f),
    body: { questionId: f.questions[0]?.id ?? "" },
  }),
  "PUT /api/study/{moduleId}/questions/{questionId}/marks": (f) => ({
    ...studyProbe(f),
    body: { favorite: true, doubtful: false },
  }),
  "GET /api/modules/{id}/cases/manage": (f) => ({ params: { id: f.moduleId } }),
  "POST /api/modules/{id}/cases": (f) => ({ params: { id: f.moduleId }, body: caseBody }),
  "GET /api/cases/{id}/manage": (f) => ({ params: { id: f.caseId } }),
  "PUT /api/cases/{id}": (f) => ({ params: { id: f.caseId }, body: caseBody }),
  "GET /api/modules/{id}/cases": (f) => ({ params: { id: f.moduleId } }),
  "GET /api/cases/{id}": (f) => ({ params: { id: f.caseId } }),
  "POST /api/cases/{id}/decision": (f) => ({
    params: { id: f.caseId },
    body: { version: 2, selected: "A" },
  }),
  "GET /api/auth/oidc/{provider}/start":() => ({ params: { provider: "google" } }),
  "GET /api/auth/oidc/{provider}/callback": () => ({ params: { provider: "google" } }),
  "POST /api/files/images": (f) => ({
    form: () => uploadForm(f.image, { purpose: "question_image" }),
  }),
  "POST /api/files/proofs": () => ({ form: () => uploadForm(pdfFile()) }),
  "GET /api/files/{id}": (f) => ({ params: { id: f.imageFileId } }),
  "GET /api/achievements": () => ({}),
  "GET /api/achievements/summary": () => ({}),
  // El uuid no es de ningún fichero: la sonda no crea logros.
  "POST /api/achievements": () => ({ body: achievementBody(PROBE_UUID) }),
  "PUT /api/achievements/{id}": (f) => ({
    params: { id: f.achievementId },
    body: achievementBody(PROBE_UUID),
  }),
  "DELETE /api/achievements/{id}": (f) => ({ params: { id: f.achievementId } }),
  "GET /api/achievements/review": () => ({}),
  "POST /api/achievements/{id}/review": (f) => {
    const body = { decision: "validate", revision: 1 };
    return {
      params: { id: f.achievementId },
      body,
      prepare: async () => {
        await f.db
          .update(achievement)
          .set({ status: "pending" })
          .where(eq(achievement.id, f.achievementId));
        const [row] = await f.db
          .select({ revision: achievement.revision })
          .from(achievement)
          .where(eq(achievement.id, f.achievementId));
        body.revision = row?.revision ?? 1;
      },
    };
  },
};

/** Excepciones a las claves prohibidas, cada una con su motivo en un comentario. */
export const ALLOWED_KEYS: Record<string, string[]> = {
  // Es la solución docente de la pregunta, no la respuesta de nadie.
  "GET /api/questions/{id}": ["correct"],
};

/**
 * Únicas operaciones de hospital en las que la consulta de plataforma puede tener
 * éxito. Escrita a mano: no se deriva de `PLATFORM_READS`.
 */
export const PLATFORM_READ_OPERATIONS: readonly string[] = [
  "GET /api/courses",
  "GET /api/courses/{courseId}/students",
  "GET /api/courses/{courseId}/invitations",
  "GET /api/files/{id}",
  "GET /api/modules",
  "GET /api/modules/{id}",
  "GET /api/library",
  "GET /api/dashboard/admin",
  "GET /api/modules/{id}/questions",
  "GET /api/questions/csv-template",
  "GET /api/questions/{id}",
  "GET /api/modules/{id}/questions/export",
  "GET /api/modules/{id}/cases/manage",
  "GET /api/cases/{id}/manage",
  "GET /api/achievements/review",
];

/** La fecha de último acceso no sale para nadie (RF-DSH-09). */
export const ACCESS_DATE = "2001-02-03";
const ACCESS_KEY = /last_?access/i;

function hasAccessKey(value: unknown): boolean {
  if (Array.isArray(value)) return value.some(hasAccessKey);
  if (typeof value !== "object" || value === null) return false;
  return Object.entries(value).some(([key, item]) => ACCESS_KEY.test(key) || hasAccessKey(item));
}

const PRIVATE_KEYS = [
  "selected",
  "isCorrect",
  "correct",
  "favorite",
  "doubtful",
  "score",
  "decision",
  "answers",
];
const PRIVATE_NUMBERS = [7.3, 4.1];
const CALLERS = ["tutor", "admin", "resident2", "platform", "platformView"] as const;
const ISO_INSTANT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:?\d{2})$/;
const MARGIN_MS = 5000;

type Caller = (typeof CALLERS)[number];
type Reply = { status: number; text: string };

const keyOf = (op: Operation) => `${op.method} ${op.path}`;

function parse(text: string): { value: unknown } | null {
  try {
    return { value: JSON.parse(text) as unknown };
  } catch {
    return null;
  }
}

function hasPrivateData(value: unknown, allowed: readonly string[]): boolean {
  if (typeof value === "number") return PRIVATE_NUMBERS.includes(value);
  if (Array.isArray(value)) return value.some((item) => hasPrivateData(item, allowed));
  if (typeof value !== "object" || value === null) return false;
  return Object.entries(value).some(
    ([key, item]) =>
      (!allowed.includes(key) && (PRIVATE_KEYS.includes(key) || key.startsWith("attempt"))) ||
      hasPrivateData(item, allowed),
  );
}

/** Sustituye los instantes generados durante el recorrido. */
function normalize(value: unknown, from: number, to: number): unknown {
  if (typeof value === "string" && ISO_INSTANT.test(value)) {
    const time = Date.parse(value);
    return time >= from - MARGIN_MS && time <= to + MARGIN_MS ? "<now>" : value;
  }
  if (Array.isArray(value)) return value.map((item) => normalize(item, from, to));
  if (typeof value !== "object" || value === null) return value;
  return Object.fromEntries(
    Object.entries(value).map(([key, item]) => [key, normalize(item, from, to)]),
  );
}

async function call(app: OpenAPIHono, op: Operation, probe: Probe, who: Caller): Promise<Reply> {
  const path = op.path.replaceAll(/\{([^}]+)\}/g, (_, name: string) =>
    encodeURIComponent(probe.params?.[name] ?? ""),
  );
  const query = new URLSearchParams(probe.query).toString();
  const hasBody = probe.body !== undefined;
  await probe.prepare?.();
  const response = await app.request(query ? `${path}?${query}` : path, {
    method: op.method,
    headers: {
      "x-test-actor": who,
      ...(hasBody ? { "content-type": "application/json" } : {}),
    },
    ...(hasBody ? { body: JSON.stringify(probe.body) } : {}),
    ...(probe.form ? { body: probe.form() } : {}),
  });
  return { status: response.status, text: await response.text() };
}

export async function checkPrivacy(
  app: OpenAPIHono,
  i: { fixture: Fixture; probes: typeof PROBES; allowedKeys: typeof ALLOWED_KEYS },
): Promise<string[]> {
  const faults = new Set<string>();
  const fault = (rule: string, who: string, op: Operation) =>
    faults.add(`${rule} ${who} ${keyOf(op)}`);

  const targets: { op: Operation; probe: Probe }[] = [];
  for (const op of listOperations(app)) {
    const factory = i.probes[keyOf(op)];
    const needsProbe = op.method !== "GET" || op.hasBody || op.path.includes("{");
    if (!factory && needsProbe) fault("no-probe", "-", op);
    else targets.push({ op, probe: factory?.(i.fixture) ?? {} });
  }

  async function sweep(selected: typeof targets): Promise<Map<string, Reply>> {
    const replies = new Map<string, Reply>();
    for (const { op, probe } of selected) {
      let staffSucceeded = false;
      for (const who of CALLERS) {
        const reply = await call(app, op, probe, who);
        replies.set(`${who} ${keyOf(op)}`, reply);
        const ok = reply.status >= 200 && reply.status < 300;
        if (ok && (who === "tutor" || who === "admin")) staffSucceeded = true;

        if (reply.text.includes("SENTINEL_")) fault("sentinel", who, op);
        const json = parse(reply.text);
        if (reply.text.includes(ACCESS_DATE) || (json && hasAccessKey(json.value))) {
          fault("last-access", who, op);
        }
        const allowed = i.allowedKeys[keyOf(op)] ?? [];
        if (op.audience !== "self" && json && hasPrivateData(json.value, allowed)) {
          fault("private-key", who, op);
        }
        const rule: PermissionRule | undefined = PERMISSIONS[op.auth as Action];
        const listed = who === "platformView" && PLATFORM_READ_OPERATIONS.includes(keyOf(op));
        if (listed && !ok) fault("platform-read", who, op);
        const outsider = who === "platform" || (who === "platformView" && !listed);
        if (outsider && rule?.scope === "hospital") {
          if (reply.status !== 403 && reply.status !== 404) fault("platform", who, op);
        }
      }
      if (op.audience === "staff" && !staffSucceeded) fault("ineffective-probe", "-", op);
    }
    return replies;
  }

  const reads = targets.filter(({ op }) => op.method === "GET");
  const writes = targets.filter(({ op }) => op.method !== "GET");

  // Prueba diferencial: solo cambian los datos privados del titular.
  const from = Date.now();
  await i.fixture.setPrivateState("a");
  const before = await sweep(reads);
  await i.fixture.setPrivateState("b");
  const after = await sweep(reads);
  const to = Date.now();

  const comparable = (reply: Reply | undefined) => {
    if (!reply) return undefined;
    const json = parse(reply.text);
    return { status: reply.status, body: json ? normalize(json.value, from, to) : reply.text };
  };
  for (const { op } of reads) {
    for (const who of CALLERS) {
      const id = `${who} ${keyOf(op)}`;
      if (!isDeepStrictEqual(comparable(before.get(id)), comparable(after.get(id)))) {
        fault("differential", who, op);
      }
    }
  }

  // Las escrituras, después: podrían alterar la comparación anterior.
  for (const state of ["a", "b"] as const) {
    await i.fixture.setPrivateState(state);
    await sweep(writes);
  }
  await i.fixture.setPrivateState("a");

  return [...faults];
}
