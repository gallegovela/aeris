// Datos ficticios sobre un esquema temporal que se borra al terminar.
import {
  clinicalCase,
  clinicalCaseVersion,
  createDb,
  createPool,
  enrollment,
  ensureAccount,
  findCourses,
  insertAchievement,
  insertFile,
  insertHospitalWithAdmins,
  invitation,
  membership,
  moduleCourse,
  question,
  questionConfirmation,
  questionVersion,
  replaceInvitationCourses,
  runMigrations,
  studyModule,
  uuidv7,
} from "@aeris/db";
import type { Actor, Enrollment, EnrollmentRole } from "@aeris/shared";
import { eq } from "drizzle-orm";
import {
  attempt,
  attemptItem,
  caseDecision,
  questionAnswer,
  questionMark,
  studyCursor,
} from "../../../../packages/db/src/schema/private.js";
import { withTempSchema } from "../../../../packages/db/src/testing/temp-schema.js";
import { createMemoryStorage } from "../../src/files/storage.js";
import { memberActor, platformActor, platformViewActor } from "./actors.js";
import { pngImage } from "./files.js";
import { ACCESS_DATE } from "./privacy.js";

export type Database = ReturnType<typeof createDb>;

export interface FixtureQuestion {
  id: string;
  versionId: string;
}

export interface Fixture {
  db: Database;
  hospitalId: string;
  adminMembershipIds: string[];
  /** El titular de los datos privados. */
  ownerMembershipId: string;
  /** Segundo residente, sin datos privados. */
  otherResidentMembershipId: string;
  /** Publicado y asignado a R1. */
  moduleId: string;
  /** El itinerario por defecto. */
  itineraryId: string;
  questions: FixtureQuestion[];
  /** Caso publicado del módulo; su versión vigente es la 2. */
  caseId: string;
  caseVersionIds: string[];
  /** R1 (el del tutor y los residentes) y R2 del itinerario por defecto. */
  courseId: string;
  otherCourseId: string;
  /** Almacén en memoria de los ficheros. */
  storage: ReturnType<typeof createMemoryStorage>;
  /** Imagen de pregunta ficticia, subida por el tutor. */
  imageFileId: string;
  /** El contenido de esa imagen. */
  image: Buffer;
  /** Logro `pending` del titular, con su fila `file` (sin objeto en el almacén). */
  achievementId: string;
  /** Invitación pendiente de residente de R1, creada por el tutor. */
  invitationId: string;
  /** La deja como al principio, aunque se haya retirado. */
  restoreInvitation(): Promise<void>;
  /** Quienes no son el titular. */
  actors: Record<"tutor" | "admin" | "resident2" | "platform" | "platformView", Actor>;
  owner: Actor;
  /** Cambia solo las tablas privadas del titular; repetible en ambos sentidos. */
  setPrivateState(state: "a" | "b"): Promise<void>;
}

export async function createModule(
  db: Database,
  hospitalId: string,
  size: number,
): Promise<{ moduleId: string; questions: FixtureQuestion[] }> {
  const moduleId = uuidv7();
  const { itineraryId } = await firstCourse(db, hospitalId);
  await db
    .insert(studyModule)
    .values({ id: moduleId, hospitalId, itineraryId, name: "Módulo ficticio", cover: 1 });

  const questions = Array.from({ length: size }, () => ({ id: uuidv7(), versionId: uuidv7() }));
  await db.insert(question).values(
    questions.map((q, index) => ({
      id: q.id,
      hospitalId,
      moduleId,
      position: index + 1,
      topic: "Tema ficticio",
    })),
  );
  await db.insert(questionVersion).values(
    questions.map((q) => ({
      id: q.versionId,
      hospitalId,
      questionId: q.id,
      version: 1,
      stem: "Pregunta ficticia",
      options: ["Opción 1", "Opción 2", "Opción 3", "Opción 4"],
      correct: "A",
      explanation: "Comentario ficticio.",
    })),
  );
  for (const q of questions) {
    await db.update(question).set({ currentVersionId: q.versionId }).where(eq(question.id, q.id));
  }
  return { moduleId, questions };
}

/** R1 del itinerario por defecto, que crea el alta del hospital. */
async function firstCourse(db: Database, hospitalId: string) {
  const [first] = await findCourses(db, hospitalId);
  if (!first) throw new Error("El hospital no tiene cursos");
  return { itineraryId: first.itineraryId, courseId: first.id };
}

/** Miembro inscrito en R1 con ese rol. */
async function addMember(db: Database, hospitalId: string, role: EnrollmentRole, name: string) {
  const id = uuidv7();
  const accountId = await db.transaction((tx) => ensureAccount(tx, `${name}@fixture.example`));
  await db
    .insert(membership)
    .values({ id, hospitalId, accountId, alias: name, status: "active" });
  const course = await firstCourse(db, hospitalId);
  await db
    .insert(enrollment)
    .values({ ...course, id: uuidv7(), hospitalId, membershipId: id, role });
  return { id, accountId, enrollments: [{ ...course, role }] };
}

async function createCaseVersions(db: Database, hospitalId: string, moduleId: string) {
  const caseId = uuidv7();
  await db.insert(clinicalCase).values({ id: caseId, hospitalId, moduleId, published: true });
  const ids = [uuidv7(), uuidv7()];
  await db.insert(clinicalCaseVersion).values(
    ids.map((id, index) => ({
      id,
      hospitalId,
      caseId,
      version: index + 1,
      title: "Caso ficticio",
      body: "Caso clínico inventado; no corresponde a ningún paciente.",
      options: ["Decisión 1", "Decisión 2"],
      referenceOption: "A",
      explanation: "Comentario ficticio.",
    })),
  );
  await db
    .update(clinicalCase)
    .set({ currentVersionId: ids[1] })
    .where(eq(clinicalCase.id, caseId));
  return { caseId, ids };
}

const STATES = {
  a: {
    selected: "A",
    isCorrect: true,
    marks: 2,
    marked: true,
    attempts: 1,
    score: "7.3",
    correctCount: 7,
    config: "SENTINEL_CONFIG_Z",
    decision: "SENTINEL_DECISION_Z",
    decisions: 1,
    cursor: 0,
    day: "2026-01-15",
  },
  b: {
    selected: "B",
    isCorrect: false,
    marks: 3,
    marked: false,
    attempts: 2,
    score: "4.1",
    correctCount: 4,
    config: "SENTINEL_CONFIG_W",
    decision: "SENTINEL_DECISION_W",
    decisions: 2,
    cursor: 1,
    day: "2026-02-20",
  },
} as const;

async function writePrivateState(
  fixture: Omit<Fixture, "setPrivateState">,
  confirmationIds: string[],
  state: "a" | "b",
): Promise<void> {
  const data = STATES[state];
  // Todos los instantes fijos: la prueba diferencial compara respuestas.
  const at = new Date(`${data.day}T10:00:00Z`);
  const own = { hospitalId: fixture.hospitalId, membershipId: fixture.ownerMembershipId };
  const id = fixture.ownerMembershipId;

  await fixture.db.transaction(async (tx) => {
    await tx.delete(questionAnswer).where(eq(questionAnswer.membershipId, id));
    await tx.delete(questionMark).where(eq(questionMark.membershipId, id));
    await tx.delete(attemptItem).where(eq(attemptItem.membershipId, id));
    await tx.delete(attempt).where(eq(attempt.membershipId, id));
    await tx.delete(caseDecision).where(eq(caseDecision.membershipId, id));
    await tx.delete(studyCursor).where(eq(studyCursor.membershipId, id));

    await tx.insert(questionAnswer).values(
      confirmationIds.map((confirmationId) => ({
        ...own,
        confirmationId,
        selected: data.selected,
        isCorrect: data.isCorrect,
      })),
    );
    await tx.insert(questionMark).values(
      fixture.questions.slice(0, data.marks).map((q) => ({
        ...own,
        questionId: q.id,
        favorite: data.marked,
        doubtful: data.marked,
      })),
    );
    for (let n = 0; n < data.attempts; n += 1) {
      const attemptId = uuidv7();
      await tx.insert(attempt).values({
        ...own,
        id: attemptId,
        moduleId: fixture.moduleId,
        status: "submitted",
        config: { note: data.config },
        createdAt: at,
        closedAt: at,
        correctCount: data.correctCount,
        score: data.score,
      });
      await tx.insert(attemptItem).values(
        fixture.questions.map((q, index) => ({
          ...own,
          id: uuidv7(),
          attemptId,
          position: index + 1,
          questionId: q.id,
          versionId: q.versionId,
          optionOrder: [0, 1, 2, 3],
          selected: data.selected,
        })),
      );
    }
    await tx.insert(caseDecision).values(
      fixture.caseVersionIds.slice(0, data.decisions).map((caseVersionId) => ({
        ...own,
        caseVersionId,
        selected: data.decision,
        decidedAt: at,
      })),
    );
    const cursor = fixture.questions[data.cursor];
    if (!cursor) throw new Error("Faltan preguntas en la fixture");
    await tx
      .insert(studyCursor)
      .values({ ...own, moduleId: fixture.moduleId, questionId: cursor.id, updatedAt: at });
  });
}

async function seed(db: Database, size: number): Promise<Fixture> {
  const { hospitalId, membershipIds } = await db.transaction((tx) =>
    insertHospitalWithAdmins(tx, {
      name: "Hospital ficticio",
      slug: "fixture",
      adminEmails: ["admin1@fixture.example", "admin2@fixture.example"],
    }),
  );
  const tutor = await addMember(db, hospitalId, "tutor", "tutor");
  const owner = await addMember(db, hospitalId, "resident", "titular");
  const other = await addMember(db, hospitalId, "resident", "segundo");
  // Una fecha reconocible: la prueba de privacidad comprueba que no sale.
  await db
    .update(membership)
    .set({ lastAccessOn: ACCESS_DATE })
    .where(eq(membership.hospitalId, hospitalId));
  const { moduleId, questions } = await createModule(db, hospitalId, size);
  const { caseId, ids: caseVersionIds } = await createCaseVersions(db, hospitalId, moduleId);

  const confirmations = questions.slice(0, 3).map((q) => ({
    id: uuidv7(),
    hospitalId,
    membershipId: owner.id,
    questionId: q.id,
    versionId: q.versionId,
    confirmedAt: new Date("2026-01-10T10:00:00Z"),
    confirmedYear: 2026,
  }));
  await db.insert(questionConfirmation).values(confirmations);

  const [r1, r2] = await findCourses(db, hospitalId);
  if (!r1 || !r2) throw new Error("El hospital no tiene cursos");
  await db.update(studyModule).set({ published: true }).where(eq(studyModule.id, moduleId));
  await db
    .insert(moduleCourse)
    .values({ hospitalId, moduleId, itineraryId: r1.itineraryId, courseId: r1.id });
  const invitationId = uuidv7();
  const invited = "invitado@fixture.example";
  async function restoreInvitation() {
    if (!r1) return;
    await db.transaction(async (tx) => {
      await ensureAccount(tx, invited);
      await tx
        .insert(invitation)
        .values({
          id: invitationId,
          hospitalId,
          email: invited,
          alias: "Invitado",
          createdBy: tutor.id,
        })
        .onConflictDoUpdate({ target: invitation.id, set: { revokedAt: null, joinDate: null } });
      await replaceInvitationCourses(tx, hospitalId, invitationId, [
        {
          itineraryId: r1.itineraryId,
          courseId: r1.id,
          role: "resident",
          grantedOn: "2026-01-01",
        },
      ]);
    });
  }
  await restoreInvitation();

  const storage = createMemoryStorage();
  const image = await pngImage();
  const imageFileId = uuidv7();
  const storageKey = `${hospitalId}/${imageFileId}`;
  await storage.put(storageKey, image, "image/png");
  await insertFile(db, {
    id: imageFileId,
    hospitalId,
    ownerMembershipId: tutor.id,
    purpose: "question_image",
    mime: "image/png",
    bytes: image.length,
    storageKey,
    encrypted: false,
  });

  const proofFileId = uuidv7();
  await insertFile(db, {
    id: proofFileId,
    hospitalId,
    ownerMembershipId: owner.id,
    purpose: "achievement_proof",
    mime: "application/pdf",
    bytes: 1,
    storageKey: `${hospitalId}/${proofFileId}`,
    encrypted: true,
  });
  const achievementId = uuidv7();
  await insertAchievement(db, {
    id: achievementId,
    hospitalId,
    membershipId: owner.id,
    category: "other",
    title: "Logro ficticio",
    doneOn: "2026-01-10",
    description: null,
    fileId: proofFileId,
  });

  const [admin] = await db
    .select({ accountId: membership.accountId })
    .from(membership)
    .where(eq(membership.id, membershipIds[0] ?? ""));

  const actor = (
    role: "resident" | "tutor" | "admin",
    member: { id: string; accountId?: string; enrollments?: Enrollment[] },
  ) =>
    memberActor({
      role,
      hospitalId,
      membershipId: member.id,
      accountId: member.accountId,
      enrollments: member.enrollments,
    });

  const platformAccountId = await db.transaction((tx) =>
    ensureAccount(tx, "plataforma@fixture.example"),
  );

  const fixture: Omit<Fixture, "setPrivateState"> = {
    db,
    hospitalId,
    adminMembershipIds: membershipIds,
    ownerMembershipId: owner.id,
    otherResidentMembershipId: other.id,
    moduleId,
    itineraryId: r1.itineraryId,
    questions,
    caseId,
    caseVersionIds,
    courseId: r1.id,
    otherCourseId: r2.id,
    invitationId,
    restoreInvitation,
    achievementId,
    storage,
    imageFileId,
    image,
    actors: {
      tutor: actor("tutor", tutor),
      admin: actor("admin", { id: membershipIds[0] ?? "", accountId: admin?.accountId }),
      resident2: actor("resident", other),
      platform: platformActor(platformAccountId),
      platformView: platformViewActor(hospitalId, platformAccountId),
    },
    owner: actor("resident", owner),
  };
  const confirmationIds = confirmations.map((c) => c.id);
  const setPrivateState = (state: "a" | "b") => writePrivateState(fixture, confirmationIds, state);
  await setPrivateState("a");
  return { ...fixture, setPrivateState };
}

export async function withFixture(
  fn: (fixture: Fixture) => Promise<void>,
  options: { questions?: number } = {},
): Promise<void> {
  const databaseUrl = process.env.DATABASE_URL ?? "";
  await withTempSchema(async (schema) => {
    await runMigrations(databaseUrl, schema);
    const pool = createPool(databaseUrl, schema);
    try {
      await fn(await seed(createDb(pool), options.questions ?? 4));
    } finally {
      await pool.end();
    }
  });
}
