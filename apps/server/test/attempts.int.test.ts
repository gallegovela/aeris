// Cubre: CA-PRA-05, CA-PRA-06, CA-PRA-07, CA-PRA-10, CA-PRA-23, CA-PRA-25, CA-PRA-27, CA-PRA-29, CA-PRA-31
import { studyModule } from "@aeris/db";
import type { Attempt, AttemptSetup } from "@aeris/shared";
import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import {
  answer,
  attemptOf,
  attemptRows,
  createdAttempt,
  getSetup,
  historyOf,
  NO_ATTEMPTS,
  postAttempt,
  putSelection,
  submit,
  submitted,
} from "./support/attempts.js";
import { type Harness, withAuth } from "./support/auth.js";
import { confirmStudy, putMarks, studySetup } from "./support/study.js";

const setup = (h: Harness, size = 3) => studySetup(h, size, { simulationsAllowed: true });

const allowSimulations = (h: Harness, moduleId: string, simulationsAllowed: boolean) =>
  h.db.update(studyModule).set({ simulationsAllowed }).where(eq(studyModule.id, moduleId));

const later = (h: Harness, minutes: number) => {
  h.clock.now = new Date(h.clock.now.getTime() + minutes * 60_000);
};

const selectedOf = (attempt: Attempt) => attempt.items.map((item) => item.selected);

describe("simulacros", () => {
  it("sin solución con el intento abierto; aparece al entregar", async () => {
    await withAuth(async (h) => {
      const s = await setup(h);
      const { cookie } = s.resident;

      const options = await getSetup(h, cookie, s.moduleId);
      expect(options.status).toBe(200);
      expect(options.body as unknown as AttemptSetup).toMatchObject({
        total: 3,
        topics: ["Tema ficticio"],
      });

      const open = await createdAttempt(h, cookie, s.moduleId);
      await answer(h, cookie, open, ["B"]);
      const read = await attemptOf(h, cookie, open.id);
      expect(read).toMatchObject({
        status: "open",
        result: null,
        deadlineAt: null,
        closedAt: null,
        remainingSeconds: null,
      });
      expect(read.items.map((item) => item.solution)).toEqual([null, null, null]);
      expect(selectedOf(read)).toEqual(["B", null, null]);
      const text = JSON.stringify(read);
      for (const secret of ["correct", "explanation", "Comentario", "sourceUrl", "score"]) {
        expect(text).not.toContain(secret);
      }

      const closed = await submitted(h, cookie, open.id);
      expect(closed.status).toBe("submitted");
      expect(closed.items[0]?.solution).toEqual({
        correct: "A",
        explanation: "Comentario ficticio.",
        reference: "",
        sourceUrl: null,
      });
    });
  });

  it("vencido con la web cerrada: corregido con lo guardado al consultarlo", async () => {
    await withAuth(async (h) => {
      const s = await setup(h);
      const { cookie } = s.resident;
      const open = await createdAttempt(h, cookie, s.moduleId, { minutes: 5 });
      expect(open.remainingSeconds).toBe(300);
      await answer(h, cookie, open, ["A", "B"]);
      const historyAttempt = await createdAttempt(h, cookie, s.moduleId, { minutes: 5 });

      later(h, 60);
      const read = await attemptOf(h, cookie, open.id);
      expect(read).toMatchObject({
        status: "expired",
        closedAt: open.deadlineAt,
        remainingSeconds: null,
        result: { correct: 1, score: 3.3 },
      });
      // El historial también cierra el que nadie ha abierto.
      const listed = (await historyOf(h, cookie)).find((a) => a.id === historyAttempt.id);
      expect(listed).toMatchObject({
        status: "expired",
        closedAt: historyAttempt.deadlineAt,
        result: { correct: 0, score: 0 },
      });
    });
  });

  it("nota 6,0 con 6 aciertos de 10 y 1 en blanco", async () => {
    await withAuth(async (h) => {
      const s = await setup(h, 10);
      const { cookie } = s.resident;
      const open = await createdAttempt(h, cookie, s.moduleId, { count: 10 });
      await answer(h, cookie, open, ["A", "A", "A", "A", "A", "A", "B", "B", "B"]);

      const closed = await submitted(h, cookie, open.id);
      expect(closed.result).toEqual({ correct: 6, score: 6 });
    });
  });

  it("no permitidos: crear da 403 y los ya creados se continúan y revisan", async () => {
    await withAuth(async (h) => {
      const s = await setup(h);
      const { cookie } = s.resident;
      const open = await createdAttempt(h, cookie, s.moduleId);
      await allowSimulations(h, s.moduleId, false);
      const before = await attemptRows(h);

      for (const response of [
        await postAttempt(h, cookie, s.moduleId),
        await getSetup(h, cookie, s.moduleId),
      ]) {
        expect(response.status).toBe(403);
        expect(response.body).toMatchObject({ error: "SimulationsDisabled" });
      }
      expect(await attemptRows(h)).toEqual(before);

      await answer(h, cookie, open, ["A"]);
      expect((await submitted(h, cookie, open.id)).status).toBe("submitted");
      expect(await historyOf(h, cookie)).toHaveLength(1);
    });
  });

  it("409 tras vencer o entregar: la nota usa solo lo guardado antes", async () => {
    await withAuth(async (h) => {
      const s = await setup(h);
      const { cookie } = s.resident;
      const open = await createdAttempt(h, cookie, s.moduleId, { minutes: 1 });
      await answer(h, cookie, open, ["A"]);

      later(h, 1);
      const itemId = open.items[1]?.itemId ?? "";
      const late = await putSelection(h, cookie, open.id, itemId, "A");
      expect(late.status).toBe(409);
      expect(late.body).toMatchObject({ error: "AttemptClosed" });
      // El cierre se guarda aunque la petición falle.
      const { attempts } = await attemptRows(h);
      expect(attempts.map((row) => row.status)).toEqual(["expired"]);
      expect((await attemptOf(h, cookie, open.id)).result).toEqual({ correct: 1, score: 3.3 });
      expect((await putSelection(h, cookie, open.id, itemId, "A")).status).toBe(409);
      // Entregar un vencido no lo reabre ni lo cambia.
      expect((await submitted(h, cookie, open.id)).status).toBe("expired");
    });
  });

  it("opción inexistente: 422; en blanco se puede volver a dejar", async () => {
    await withAuth(async (h) => {
      const s = await setup(h);
      const { cookie } = s.resident;
      const open = await createdAttempt(h, cookie, s.moduleId);
      const itemId = open.items[0]?.itemId ?? "";

      expect((await putSelection(h, cookie, open.id, itemId, "C")).status).toBe(422);
      expect((await putSelection(h, cookie, open.id, itemId, "Z")).status).toBe(422);
      expect((await putSelection(h, cookie, open.id, open.id, "A")).status).toBe(404);
      await answer(h, cookie, open, ["A"]);
      await answer(h, cookie, open, [null]);
      expect(selectedOf(await attemptOf(h, cookie, open.id))).toEqual([null, null, null]);
    });
  });

  it("filtros: se usan todas las que cumplen; sin ninguna, 422 sin crear", async () => {
    await withAuth(async (h) => {
      const s = await setup(h, 5);
      const { cookie } = s.resident;

      for (const change of [
        { status: "failed" as const },
        { status: "favorite" as const },
        { topics: ["Otro tema"] },
      ]) {
        const response = await postAttempt(h, cookie, s.moduleId, change);
        expect(response.status).toBe(422);
        expect(response.body).toMatchObject({ error: "NoQuestionsMatch" });
      }
      expect(await attemptRows(h)).toEqual(NO_ATTEMPTS);

      const all = await createdAttempt(h, cookie, s.moduleId, { count: 20 });
      expect(all.items.map((item) => item.position)).toEqual([1, 2, 3, 4, 5]);
      expect((await createdAttempt(h, cookie, s.moduleId, { count: 2 })).items).toHaveLength(2);

      // Los estados salen del estudio guiado.
      expect((await confirmStudy(h, cookie, s.moduleId, s.first, "B")).status).toBe(200);
      const marks = { favorite: true, doubtful: false };
      expect((await putMarks(h, cookie, s.moduleId, s.second.id, marks)).status).toBe(204);
      for (const status of ["failed", "answered", "favorite"] as const) {
        const filtered = await createdAttempt(h, cookie, s.moduleId, { count: 20, status });
        expect(filtered.items).toHaveLength(1);
      }
    });
  });

  it("historial: abiertos y entregados, del más reciente al más antiguo", async () => {
    await withAuth(async (h) => {
      const s = await setup(h);
      const { cookie } = s.resident;
      const first = await createdAttempt(h, cookie, s.moduleId);
      await answer(h, cookie, first, ["A"]);
      await submitted(h, cookie, first.id);
      later(h, 1);
      const second = await createdAttempt(h, cookie, s.moduleId, { count: 2 });
      await answer(h, cookie, second, ["B"]);

      expect(await historyOf(h, cookie)).toMatchObject([
        { id: second.id, status: "open", total: 2, answered: 1, result: null },
        {
          id: first.id,
          status: "submitted",
          total: 3,
          answered: 1,
          result: { correct: 1, score: 3.3 },
        },
      ]);
      expect(selectedOf(await attemptOf(h, cookie, second.id))).toEqual(["B", null]);
    });
  });

  it("una vez: dos entregas simultáneas cierran el intento una sola vez", async () => {
    await withAuth(async (h) => {
      const s = await setup(h);
      const { cookie } = s.resident;
      const open = await createdAttempt(h, cookie, s.moduleId);
      await answer(h, cookie, open, ["A", "A"]);

      const replies = await Promise.all([submit(h, cookie, open.id), submit(h, cookie, open.id)]);
      expect(replies.map((r) => r.status)).toEqual([200, 200]);
      expect(replies[0]?.body).toEqual(replies[1]?.body);
      expect(replies[0]?.body).toMatchObject({ result: { correct: 2, score: 6.7 } });
    });
  });

  it("una vez: entregar a la vez que guardar deja la nota de lo guardado", async () => {
    await withAuth(async (h) => {
      const s = await setup(h);
      const { cookie } = s.resident;
      const open = await createdAttempt(h, cookie, s.moduleId);
      const itemId = open.items[0]?.itemId ?? "";

      const [saved, closed] = await Promise.all([
        putSelection(h, cookie, open.id, itemId, "A"),
        submit(h, cookie, open.id),
      ]);
      expect(closed.status).toBe(200);
      expect([204, 409]).toContain(saved.status);
      const correct = saved.status === 204 ? 1 : 0;
      expect((await attemptOf(h, cookie, open.id)).result?.correct).toBe(correct);
    });
  });
});
