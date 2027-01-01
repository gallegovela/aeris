// Simulacros (M08). El intento y la nota son del titular: solo se leen por el
// repositorio privado. El servidor congela versiones y orden, controla el límite y
// corrige; con el intento abierto la solución no sale.
import {
  getVersionKeys,
  listSimulationPool,
  listVersionContents,
  type ModuleRecord,
  uuidv7,
} from "@aeris/db";
import {
  asOwner,
  closeAttempt,
  findAttempt,
  findAttemptItem,
  insertAttempt,
  listAttemptItems,
  listAttemptRows,
  lockAttempt,
  type PrivateScope,
  saveAttemptSelection,
  type StoredAttempt,
} from "@aeris/db/private";
import {
  type Actor,
  type Attempt,
  type AttemptConfig,
  type AttemptSetup,
  type AttemptsResponse,
  DomainError,
  filterPool,
  gradeAttempt,
  type Letter,
  LETTERS,
  letterSchema,
  shuffled,
} from "@aeris/shared";
import type { AppDeps } from "../app.js";
import { findResidentModule, studyAccess } from "./access.js";
import { loadStudyItems } from "./study.service.js";

export type AttemptDeps = Pick<AppDeps, "db"> & {
  now: () => Date;
  /** Entero en [0, max). */
  randomInt: (max: number) => number;
};

type Tx = Parameters<typeof lockAttempt>[0];

const isExpired = (attempt: StoredAttempt, now: Date) =>
  attempt.status === "open" && attempt.deadlineAt !== null && now >= attempt.deadlineAt;

/** Con el intento bloqueado. Vencido, se cierra a su hora límite; si no, se entrega. */
async function closeOpen(
  tx: Tx,
  scope: PrivateScope,
  attempt: StoredAttempt,
  now: Date,
): Promise<void> {
  if (attempt.status !== "open") return;
  const items = await listAttemptItems(tx, scope, attempt.id);
  const keys = await getVersionKeys(
    tx,
    scope.hospitalId,
    items.map((item) => item.versionId),
  );
  const { correct, score } = gradeAttempt(
    items.map((item) => {
      const key = keys.get(item.versionId);
      if (key === undefined) throw new Error("Falta la clave de una versión del intento");
      return { correct: key, selected: item.selected };
    }),
  );
  const expiredAt = isExpired(attempt, now) ? attempt.deadlineAt : null;
  await closeAttempt(tx, scope, attempt.id, {
    status: expiredAt ? "expired" : "submitted",
    closedAt: expiredAt ?? now,
    correctCount: correct,
    score,
  });
}

/** Vencimiento perezoso: la hora se mira con el intento ya bloqueado. */
async function closeIfExpired(
  deps: AttemptDeps,
  scope: PrivateScope,
  attemptId: string,
): Promise<void> {
  await deps.db.transaction(async (tx) => {
    const attempt = await lockAttempt(tx, scope, attemptId);
    const now = deps.now();
    if (attempt && isExpired(attempt, now)) await closeOpen(tx, scope, attempt, now);
  });
}

/** El intento propio de un módulo que se sigue viendo como residente (RF-PRA-19). */
async function ownAttempt(
  deps: AttemptDeps,
  actor: Actor,
  attemptId: string,
): Promise<{ scope: PrivateScope; record: ModuleRecord; attempt: StoredAttempt }> {
  const scope = asOwner(actor);
  const attempt = await findAttempt(deps.db, scope, attemptId);
  if (!attempt) throw new DomainError("NotFound");
  const record = await findResidentModule(deps.db, actor, scope, attempt.moduleId);
  if (!record) throw new DomainError("NotFound");
  return { scope, record, attempt };
}

const resultOf = (attempt: StoredAttempt) =>
  attempt.correctCount === null || attempt.score === null
    ? null
    : { correct: attempt.correctCount, score: attempt.score };

const header = (attempt: StoredAttempt, record: ModuleRecord) => ({
  id: attempt.id,
  module: { id: record.id, name: record.name },
  status: attempt.status,
  createdAt: attempt.createdAt.toISOString(),
  deadlineAt: attempt.deadlineAt?.toISOString() ?? null,
  closedAt: attempt.closedAt?.toISOString() ?? null,
});

/** Campo a campo: abierto no sale la solución, el comentario, las fuentes ni la nota. */
async function view(
  deps: AttemptDeps,
  scope: PrivateScope,
  record: ModuleRecord,
  attemptId: string,
): Promise<Attempt> {
  const attempt = await findAttempt(deps.db, scope, attemptId);
  if (!attempt) throw new DomainError("NotFound");
  const items = await listAttemptItems(deps.db, scope, attemptId);
  const contents = await listVersionContents(
    deps.db,
    scope.hospitalId,
    items.map((item) => item.versionId),
  );
  const open = attempt.status === "open";

  return {
    ...header(attempt, record),
    remainingSeconds:
      open && attempt.deadlineAt
        ? Math.max(0, Math.ceil((attempt.deadlineAt.getTime() - deps.now().getTime()) / 1000))
        : null,
    result: open ? null : resultOf(attempt),
    items: items.map((item) => {
      const content = contents.get(item.versionId);
      if (!content) throw new Error("Falta una versión del intento");
      // Abierto, el orden de presentación; cerrado, el del banco.
      const order = open ? item.optionOrder : content.options.map((_, index) => index);
      return {
        itemId: item.id,
        position: item.position,
        topic: content.topic,
        stem: content.stem,
        imageFileId: content.imageFileId,
        imageUrl: content.imageUrl,
        options: order.map((index) => ({
          letter: letterSchema.parse(LETTERS[index]),
          text: content.options[index] ?? "",
        })),
        selected: item.selected === null ? null : letterSchema.parse(item.selected),
        solution: open
          ? null
          : {
              correct: letterSchema.parse(content.correct),
              explanation: content.explanation,
              reference: content.reference ?? "",
              sourceUrl: content.sourceUrl,
            },
      };
    }),
  };
}

/** El módulo, solo si lo ve como residente y admite simulacros. El acceso va primero. */
async function simulationAccess(deps: AttemptDeps, actor: Actor, moduleId: string) {
  const access = await studyAccess(deps.db, actor, moduleId);
  if (!access.record.simulationsAllowed) throw new DomainError("SimulationsDisabled");
  return access;
}

export async function getAttemptSetup(
  deps: AttemptDeps,
  actor: Actor,
  moduleId: string,
): Promise<AttemptSetup> {
  const { scope, record } = await simulationAccess(deps, actor, moduleId);
  const pool = await listSimulationPool(deps.db, scope.hospitalId, moduleId);
  return {
    module: { id: record.id, name: record.name },
    total: pool.length,
    topics: [...new Set(pool.map((question) => question.topic))],
  };
}

export async function createAttempt(
  deps: AttemptDeps,
  actor: Actor,
  moduleId: string,
  config: AttemptConfig,
): Promise<Attempt> {
  const { scope, record } = await simulationAccess(deps, actor, moduleId);
  const questions = new Map(
    (await listSimulationPool(deps.db, scope.hospitalId, moduleId)).map((q) => [q.questionId, q]),
  );
  const pool = filterPool(await loadStudyItems(deps.db, scope, moduleId), config).flatMap(
    (item) => questions.get(item.questionId) ?? [],
  );
  if (pool.length === 0) throw new DomainError("NoQuestionsMatch");

  const items = shuffled(pool, deps.randomInt)
    .slice(0, config.count)
    .map((question, index) => {
      const bankOrder = Array.from({ length: question.optionCount }, (_, option) => option);
      return {
        id: uuidv7(),
        position: index + 1,
        questionId: question.questionId,
        versionId: question.versionId,
        optionOrder: config.shuffleOptions ? shuffled(bankOrder, deps.randomInt) : bankOrder,
      };
    });
  const id = uuidv7();
  const now = deps.now();
  const deadlineAt =
    config.minutes === 0 ? null : new Date(now.getTime() + config.minutes * 60_000);
  await deps.db.transaction((tx) =>
    insertAttempt(tx, scope, { id, moduleId, config, deadlineAt, now, items }),
  );
  return view(deps, scope, record, id);
}

export async function listAttempts(deps: AttemptDeps, actor: Actor): Promise<AttemptsResponse> {
  const scope = asOwner(actor);
  const rows = await listAttemptRows(deps.db, scope);

  const records = new Map<string, ModuleRecord | null>();
  for (const moduleId of new Set(rows.map((row) => row.moduleId))) {
    records.set(moduleId, await findResidentModule(deps.db, actor, scope, moduleId));
  }
  const visible = rows.filter((row) => records.get(row.moduleId));

  const now = deps.now();
  const expired = visible.filter((row) => isExpired(row, now));
  for (const row of expired) await closeIfExpired(deps, scope, row.id);
  const closed = new Map(
    expired.length > 0 ? (await listAttemptRows(deps.db, scope)).map((row) => [row.id, row]) : [],
  );

  return {
    attempts: visible.flatMap((stale) => {
      const record = records.get(stale.moduleId);
      if (!record) return [];
      const row = closed.get(stale.id) ?? stale;
      return [
        {
          ...header(row, record),
          total: row.total,
          answered: row.answered,
          result: resultOf(row),
        },
      ];
    }),
  };
}

export async function getAttempt(
  deps: AttemptDeps,
  actor: Actor,
  attemptId: string,
): Promise<Attempt> {
  const { scope, record, attempt } = await ownAttempt(deps, actor, attemptId);
  if (isExpired(attempt, deps.now())) await closeIfExpired(deps, scope, attemptId);
  return view(deps, scope, record, attemptId);
}

export async function saveSelection(
  deps: AttemptDeps,
  actor: Actor,
  attemptId: string,
  itemId: string,
  selected: Letter | null,
): Promise<void> {
  const { scope } = await ownAttempt(deps, actor, attemptId);
  const outcome = await deps.db.transaction(async (tx) => {
    const attempt = await lockAttempt(tx, scope, attemptId);
    if (!attempt) throw new DomainError("NotFound");
    // Después del bloqueo: quien esperó se compara con la hora real.
    const now = deps.now();
    if (attempt.status !== "open") return "closed";
    if (isExpired(attempt, now)) {
      await closeOpen(tx, scope, attempt, now);
      return "closed";
    }
    const item = await findAttemptItem(tx, scope, attemptId, itemId);
    if (!item) throw new DomainError("NotFound");
    if (selected !== null && !item.optionOrder.includes(LETTERS.indexOf(selected))) {
      throw new DomainError("ValidationError");
    }
    await saveAttemptSelection(tx, scope, itemId, selected);
    return "saved";
  });
  // Fuera de la transacción: lanzarlo dentro desharía el cierre.
  if (outcome === "closed") throw new DomainError("AttemptClosed");
}

/** Idempotente: sobre un intento cerrado devuelve la revisión. */
export async function submitAttempt(
  deps: AttemptDeps,
  actor: Actor,
  attemptId: string,
): Promise<Attempt> {
  const { scope, record } = await ownAttempt(deps, actor, attemptId);
  await deps.db.transaction(async (tx) => {
    const attempt = await lockAttempt(tx, scope, attemptId);
    if (!attempt) throw new DomainError("NotFound");
    await closeOpen(tx, scope, attempt, deps.now());
  });
  return view(deps, scope, record, attemptId);
}
