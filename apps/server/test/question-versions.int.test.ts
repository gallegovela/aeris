// Cubre: CA-BNK-02
import { question, questionConfirmation, questionVersion } from "@aeris/db";
import { asc, eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { withAuth } from "./support/auth.js";
import { confirm, detailOf, publish, residentOf } from "./support/modules.js";
import {
  bankSetup,
  createdQuestion,
  putQuestion,
  questionInput,
  questionOf,
} from "./support/questions.js";

describe("banco de preguntas: versiones", () => {
  it("editar crea la versión 2 y la confirmación sigue en la 1", async () => {
    await withAuth(async (h) => {
      const s = await bankSetup(h);
      const id = await createdQuestion(h, s.tutor, s.moduleId);
      expect((await publish(h, s.tutor, s.moduleId)).status).toBe(204);
      const resident = await residentOf(h, s.hospital.id);
      const [row] = await h.db.select().from(question).where(eq(question.id, id));
      const versionId = row?.currentVersionId ?? "";
      await confirm(h, s.hospital.id, resident.membershipId, { id, versionId });
      const progress = (await detailOf(h, resident.cookie, s.moduleId)).progress;

      const response = await putQuestion(
        h,
        s.tutor,
        id,
        questionInput({ topic: "Otro tema", stem: "Enunciado nuevo", correct: "B" }),
      );
      expect(response.status).toBe(204);

      expect(await questionOf(h, s.tutor, id)).toMatchObject({
        version: 2,
        topic: "Otro tema",
        stem: "Enunciado nuevo",
        correct: "B",
        position: 1,
      });
      const versions = await h.db
        .select()
        .from(questionVersion)
        .where(eq(questionVersion.questionId, id))
        .orderBy(asc(questionVersion.version));
      expect(versions.map((v) => v.stem)).toEqual(["Pregunta ficticia", "Enunciado nuevo"]);
      const confirmations = await h.db.select().from(questionConfirmation);
      expect(confirmations.map((c) => c.versionId)).toEqual([versionId]);
      expect((await detailOf(h, resident.cookie, s.moduleId)).progress).toEqual(progress);
      expect(progress).toEqual({ done: 1, total: 1 });
    });
  });

  it("dos ediciones a la vez no repiten número de versión ni de pregunta", async () => {
    await withAuth(async (h) => {
      const s = await bankSetup(h);
      const id = await createdQuestion(h, s.tutor, s.moduleId);

      const edits = await Promise.all(
        ["uno", "dos", "tres"].map((stem) =>
          putQuestion(h, s.tutor, id, questionInput({ stem })),
        ),
      );
      expect(edits.map((r) => r.status)).toEqual([204, 204, 204]);
      expect((await questionOf(h, s.tutor, id)).version).toBe(4);

      await Promise.all(
        ["cuatro", "cinco"].map((stem) => createdQuestion(h, s.tutor, s.moduleId, { stem })),
      );
      const rows = await h.db.select().from(question).orderBy(asc(question.position));
      expect(rows.map((r) => r.position)).toEqual([1, 2, 3]);
    });
  });
});
