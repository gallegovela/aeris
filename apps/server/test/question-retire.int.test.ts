// Cubre: CA-BNK-06, CA-BNK-09
import { question, questionConfirmation } from "@aeris/db";
import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { withAuth } from "./support/auth.js";
import { confirm, detailOf, publish, residentOf, unpublish } from "./support/modules.js";
import {
  bankOf,
  bankSetup,
  createdQuestion,
  deleteQuestion,
  getQuestion,
  putQuestion,
  questionInput,
} from "./support/questions.js";

describe("banco de preguntas: retirar", () => {
  it("el total baja en 1 y las confirmaciones se conservan", async () => {
    await withAuth(async (h) => {
      const s = await bankSetup(h);
      const first = await createdQuestion(h, s.tutor, s.moduleId);
      await createdQuestion(h, s.tutor, s.moduleId, { stem: "Segunda" });
      expect((await publish(h, s.tutor, s.moduleId)).status).toBe(204);
      const resident = await residentOf(h, s.hospital.id);
      const [row] = await h.db.select().from(question).where(eq(question.id, first));
      await confirm(h, s.hospital.id, resident.membershipId, {
        id: first,
        versionId: row?.currentVersionId ?? "",
      });

      expect((await deleteQuestion(h, s.tutor, first)).status).toBe(204);

      expect((await detailOf(h, s.tutor, s.moduleId)).questionCount).toBe(1);
      expect((await detailOf(h, resident.cookie, s.moduleId)).progress).toEqual({
        done: 0,
        total: 1,
      });
      expect(await h.db.select().from(questionConfirmation)).toHaveLength(1);
      expect((await getQuestion(h, s.tutor, first)).status).toBe(404);
      expect((await putQuestion(h, s.tutor, first, questionInput())).status).toBe(404);
      expect((await deleteQuestion(h, s.tutor, first)).status).toBe(404);
    });
  });

  it("número no reutilizado", async () => {
    await withAuth(async (h) => {
      const s = await bankSetup(h);
      await createdQuestion(h, s.tutor, s.moduleId);
      const second = await createdQuestion(h, s.tutor, s.moduleId, { stem: "Segunda" });
      expect((await deleteQuestion(h, s.tutor, second)).status).toBe(204);
      await createdQuestion(h, s.tutor, s.moduleId, { stem: "Tercera" });

      const list = await bankOf(h, s.tutor, s.moduleId);
      expect(list.questions.map((q) => q.position)).toEqual([1, 3]);
    });
  });

  it("la última publicada no se retira hasta despublicar", async () => {
    await withAuth(async (h) => {
      const s = await bankSetup(h);
      const id = await createdQuestion(h, s.tutor, s.moduleId);
      expect((await publish(h, s.tutor, s.moduleId)).status).toBe(204);

      const denied = await deleteQuestion(h, s.tutor, id);
      expect(denied.status).toBe(422);
      expect(denied.body).toMatchObject({ error: "LastPublishedQuestion" });
      expect((await bankOf(h, s.tutor, s.moduleId)).questions).toHaveLength(1);

      expect((await unpublish(h, s.tutor, s.moduleId)).status).toBe(204);
      expect((await deleteQuestion(h, s.tutor, id)).status).toBe(204);
      expect((await bankOf(h, s.tutor, s.moduleId)).questions).toEqual([]);
    });
  });
});
